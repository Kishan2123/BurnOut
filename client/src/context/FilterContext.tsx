import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { Team } from '../types/index.js';
import { useAuth } from './AuthContext.js';

interface FilterContextType {
  dateRange: string;
  setDateRange: (range: string) => void;
  selectedTeamId: string;
  setSelectedTeamId: (teamId: string) => void;
  selectedDepartment: string;
  setSelectedDepartment: (dept: string) => void;
  teams: Team[];
  refreshTeams: () => Promise<void>;
}

const FilterContext = createContext<FilterContextType | undefined>(undefined);

export const FilterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { role } = useAuth();
  const [dateRange, setDateRange] = useState('Last 30 days');
  // Team Leader defaults to their own team ('team_eng'), Manager/HR can default to 'all'
  const [selectedTeamId, setSelectedTeamId] = useState('team_eng');
  const [selectedDepartment, setSelectedDepartment] = useState('All');
  const [teams, setTeams] = useState<Team[]>([]);

  const loadTeams = async () => {
    try {
      const res = await api.getTeams(selectedDepartment);
      if (res?.teams) {
        setTeams(res.teams);
      }
    } catch (e) {
      console.log('Failed loading teams', e);
    }
  };

  useEffect(() => {
    loadTeams();
  }, [selectedDepartment]);

  useEffect(() => {
    if (role === 'team_leader') {
      setSelectedTeamId('team_eng');
    }
  }, [role]);

  return (
    <FilterContext.Provider
      value={{
        dateRange,
        setDateRange,
        selectedTeamId,
        setSelectedTeamId,
        selectedDepartment,
        setSelectedDepartment,
        teams,
        refreshTeams: loadTeams,
      }}
    >
      {children}
    </FilterContext.Provider>
  );
};

export const useFilters = () => {
  const context = useContext(FilterContext);
  if (!context) throw new Error('useFilters must be used within FilterProvider');
  return context;
};
