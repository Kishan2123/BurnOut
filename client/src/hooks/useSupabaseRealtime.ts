import { useEffect, useRef } from 'react';
import { getSupabaseBrowserClient } from '../services/supabaseBrowser.js';

export type RealtimeTable = 'alerts' | 'risk_results' | 'anomaly_results' | 'internal_messages' | 'email_metadata';

interface UseRealtimeOptions<T = any> {
  table: RealtimeTable;
  onInsert?: (record: T) => void;
  onUpdate?: (record: T) => void;
  onDelete?: (oldRecord: T) => void;
  filter?: string;
  enabled?: boolean;
}

/**
 * Custom React hook for subscribing to Supabase Realtime table changes.
 * - Manages clean lifecycle and unsubscription on unmount
 * - Prevents duplicate channels
 * - Safely handles environments where browser Supabase is not configured
 */
export function useSupabaseRealtime<T = any>({
  table,
  onInsert,
  onUpdate,
  onDelete,
  filter,
  enabled = true,
}: UseRealtimeOptions<T>) {
  const onInsertRef = useRef(onInsert);
  const onUpdateRef = useRef(onUpdate);
  const onDeleteRef = useRef(onDelete);

  useEffect(() => {
    onInsertRef.current = onInsert;
    onUpdateRef.current = onUpdate;
    onDeleteRef.current = onDelete;
  }, [onInsert, onUpdate, onDelete]);

  useEffect(() => {
    if (!enabled) return;

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      // Browser Supabase not configured; realtime disabled gracefully
      return;
    }

    const channelName = `realtime_${table}_${Math.random().toString(36).substring(2, 9)}`;
    const channel = supabase.channel(channelName);

    const subscription = channel.on(
      'postgres_changes' as any,
      {
        event: '*',
        schema: 'public',
        table,
        filter,
      },
      (payload: any) => {
        if (payload.eventType === 'INSERT' && onInsertRef.current) {
          onInsertRef.current(payload.new as T);
        } else if (payload.eventType === 'UPDATE' && onUpdateRef.current) {
          onUpdateRef.current(payload.new as T);
        } else if (payload.eventType === 'DELETE' && onDeleteRef.current) {
          onDeleteRef.current(payload.old as T);
        }
      }
    );

    subscription.subscribe((status: string) => {
      if (status === 'SUBSCRIBED') {
        console.log(`[Realtime] Subscribed to ${table}`);
      }
    });

    return () => {
      console.log(`[Realtime] Unsubscribing from ${channelName}`);
      supabase.removeChannel(channel);
    };
  }, [table, filter, enabled]);
}
