/**
 * Isolation Forest for Unsupervised Anomaly Detection on Work-Pattern Features
 * 
 * Research Reference: Liu, Ting & Zhou (2008) "Isolation Forest", IEEE ICDM.
 * 
 * Features vector:
 * [0]: Workload change vs 4-wk baseline (%)
 * [1]: After-hours activity ratio (%)
 * [2]: Meeting hours per week (hrs)
 * [3]: Deadline concentration ratio (%)
 * [4]: Communication velocity delta (%)
 * [5]: Sentiment negative ratio (%)
 */

interface IsolationTreeNode {
  splitFeature?: number;
  splitValue?: number;
  size: number;
  left?: IsolationTreeNode;
  right?: IsolationTreeNode;
  isLeaf: boolean;
}

export class IsolationTree {
  root: IsolationTreeNode;

  constructor(data: number[][], currentHeight: number, maxHeight: number) {
    this.root = this.buildTree(data, currentHeight, maxHeight);
  }

  private buildTree(data: number[][], currentHeight: number, maxHeight: number): IsolationTreeNode {
    const numSamples = data.length;
    if (currentHeight >= maxHeight || numSamples <= 1) {
      return { size: numSamples, isLeaf: true };
    }

    const numFeatures = data[0].length;
    // Pick a random feature that has non-constant values
    const featureIndices = Array.from({ length: numFeatures }, (_, i) => i);
    // Shuffle features to find one with varied values
    let selectedFeature = -1;
    let minVal = 0;
    let maxVal = 0;

    for (let attempt = 0; attempt < numFeatures; attempt++) {
      const idx = featureIndices[Math.floor(Math.random() * featureIndices.length)];
      const vals = data.map((d) => d[idx]);
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      if (max > min) {
        selectedFeature = idx;
        minVal = min;
        maxVal = max;
        break;
      }
    }

    if (selectedFeature === -1) {
      return { size: numSamples, isLeaf: true };
    }

    // Pick uniform random split value
    const splitValue = minVal + Math.random() * (maxVal - minVal);

    const leftData = data.filter((d) => d[selectedFeature] < splitValue);
    const rightData = data.filter((d) => d[selectedFeature] >= splitValue);

    return {
      splitFeature: selectedFeature,
      splitValue,
      size: numSamples,
      isLeaf: false,
      left: this.buildTree(leftData, currentHeight + 1, maxHeight),
      right: this.buildTree(rightData, currentHeight + 1, maxHeight),
    };
  }

  pathLength(point: number[], node: IsolationTreeNode, currentDepth: number): number {
    if (node.isLeaf) {
      return currentDepth + this.averagePathLengthAdjustment(node.size);
    }

    const feature = node.splitFeature!;
    const val = node.splitValue!;

    if (point[feature] < val) {
      return node.left ? this.pathLength(point, node.left, currentDepth + 1) : currentDepth;
    } else {
      return node.right ? this.pathLength(point, node.right, currentDepth + 1) : currentDepth;
    }
  }

  private averagePathLengthAdjustment(n: number): number {
    if (n <= 1) return 0;
    if (n === 2) return 1;
    const eulerConstant = 0.5772156649;
    return 2 * (Math.log(n - 1) + eulerConstant) - (2 * (n - 1)) / n;
  }
}

export class IsolationForest {
  private trees: IsolationTree[] = [];
  private numTrees: number;
  private subSampleSize: number;

  constructor(numTrees: number = 60, subSampleSize: number = 64) {
    this.numTrees = numTrees;
    this.subSampleSize = subSampleSize;
  }

  fit(data: number[][]) {
    this.trees = [];
    const n = data.length;
    const sampleSize = Math.min(this.subSampleSize, n);
    const maxHeight = Math.ceil(Math.log2(Math.max(sampleSize, 2)));

    for (let i = 0; i < this.numTrees; i++) {
      // Subsample with replacement or without
      const subsample: number[][] = [];
      for (let j = 0; j < sampleSize; j++) {
        subsample.push(data[Math.floor(Math.random() * n)]);
      }
      this.trees.push(new IsolationTree(subsample, 0, maxHeight));
    }
  }

  predictScore(point: number[], datasetSize: number = 100): number {
    if (this.trees.length === 0) {
      return 0.5;
    }

    const totalPathLength = this.trees.reduce((sum, tree) => sum + tree.pathLength(point, tree.root, 0), 0);
    const avgPathLength = totalPathLength / this.trees.length;

    // Normalizing factor c(n)
    const n = Math.min(this.subSampleSize, datasetSize);
    const eulerConstant = 0.5772156649;
    const cN = n > 2 ? 2 * (Math.log(n - 1) + eulerConstant) - (2 * (n - 1)) / n : 1;

    // Anomaly score s(x, n) = 2^(-E(h(x)) / c(n))
    const score = Math.pow(2, -avgPathLength / cN);
    // Clamp score strictly between 0.05 and 0.98 for realistic numeric stability
    return Math.max(0.05, Math.min(0.98, Number(score.toFixed(3))));
  }
}

export const WORK_PATTERN_FEATURE_NAMES = [
  'Workload Deviation vs Baseline (%)',
  'After-Hours Activity (%)',
  'Weekly Meeting Hours (hrs)',
  'Deadline Pressure Concentration (%)',
  'Communication Velocity Delta (%)',
  'Authorized Sentiment Negative (%)',
];
