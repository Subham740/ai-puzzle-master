/**
 * PuzzleAI - Q-Learning implementation for 8-Puzzle Problem
 * 
 * This class implements a complete Reinforcement Learning agent
 * that learns to solve the 8-puzzle using Q-Learning algorithm.
 * 
 * State: Array representation of the puzzle grid [0,1,2,3,4,5,6,7,8]
 * Actions: UP(0), DOWN(1), LEFT(2), RIGHT(3)
 * Goal: Reach state [0,1,2,3,4,5,6,7,8] where 0 = empty tile
 */

const ACTIONS = {
  UP: 0,
  DOWN: 1,
  LEFT: 2,
  RIGHT: 3,
};

const ACTION_NAMES = ['UP', 'DOWN', 'LEFT', 'RIGHT'];

// Direction deltas: [row, col]
const ACTION_DELTAS = {
  [ACTIONS.UP]: [-1, 0],
  [ACTIONS.DOWN]: [1, 0],
  [ACTIONS.LEFT]: [0, -1],
  [ACTIONS.RIGHT]: [0, 1],
};

const GOAL_STATE = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const GRID_SIZE = 3;
const MAX_MOVES_PER_EPISODE = 200;

class PuzzleAI {
  constructor(config = {}) {
    // Q-Learning hyperparameters
    this.learningRate = config.learningRate || 0.1;
    this.discountFactor = config.discountFactor || 0.95;
    this.epsilon = config.epsilon || 0.1;
    this.epsilonMin = config.epsilonMin || 0.01;
    this.epsilonDecay = config.epsilonDecay || 0.995;

    // Q-Table: Map<stateKey, {action: qValue}>
    this.qTable = new Map();

    // Training statistics
    this.stats = {
      totalEpisodes: 0,
      episodesSolved: 0,
      totalMoves: 0,
      avgMovesPerEpisode: 0,
      recentRewards: [],
      solveTimes: [],
      bestSolveTime: Infinity,
      trainingHistory: [],
    };

    this.isTraining = false;
    this.trainingProgress = 0;
  }

  // ========================
  // STATE MANAGEMENT
  // ========================

  /**
   * Convert state array to a unique string key for Q-table lookup
   */
  stateToKey(state) {
    return state.join(',');
  }

  /**
   * Get Q-value for a state-action pair
   */
  getQValue(state, action) {
    const key = this.stateToKey(state);
    const stateQ = this.qTable.get(key);
    if (!stateQ) return 0;
    return stateQ[action] || 0;
  }

  /**
   * Set Q-value for a state-action pair
   */
  setQValue(state, action, value) {
    const key = this.stateToKey(state);
    if (!this.qTable.has(key)) {
      this.qTable.set(key, {});
    }
    this.qTable.get(key)[action] = value;
  }

  /**
   * Get all Q-values for a state as an object
   */
  getQValues(state) {
    const key = this.stateToKey(state);
    return this.qTable.get(key) || {};
  }

  // ========================
  // PUZZLE MECHANICS
  // ========================

  /**
   * Find the position of the empty tile (0) in the state
   */
  findEmpty(state) {
    const idx = state.indexOf(0);
    return { row: Math.floor(idx / GRID_SIZE), col: idx % GRID_SIZE };
  }

  /**
   * Get valid actions for a given state
   */
  getValidActions(state) {
    const { row, col } = this.findEmpty(state);
    const validActions = [];

    if (row > 0) validActions.push(ACTIONS.UP);
    if (row < GRID_SIZE - 1) validActions.push(ACTIONS.DOWN);
    if (col > 0) validActions.push(ACTIONS.LEFT);
    if (col < GRID_SIZE - 1) validActions.push(ACTIONS.RIGHT);

    return validActions;
  }

  /**
   * Apply an action to a state and return the new state
   * Action moves the empty tile in the specified direction
   */
  makeMove(state, action) {
    const newState = [...state];
    const { row, col } = this.findEmpty(state);
    const [dRow, dCol] = ACTION_DELTAS[action];
    const newRow = row + dRow;
    const newCol = col + dCol;

    // Validate bounds
    if (newRow < 0 || newRow >= GRID_SIZE || newCol < 0 || newCol >= GRID_SIZE) {
      return null; // Invalid move
    }

    const oldIdx = row * GRID_SIZE + col;
    const newIdx = newRow * GRID_SIZE + newCol;

    // Swap empty tile with adjacent tile
    [newState[oldIdx], newState[newIdx]] = [newState[newIdx], newState[oldIdx]];

    return newState;
  }

  /**
   * Check if the puzzle is solved
   */
  isSolved(state) {
    return state.every((val, idx) => val === GOAL_STATE[idx]);
  }

  // ========================
  // HEURISTIC FUNCTIONS
  // ========================

  /**
   * Calculate Manhattan distance heuristic
   * Sum of distances of each tile from its goal position
   */
  manhattanDistance(state) {
    let distance = 0;
    for (let i = 0; i < state.length; i++) {
      if (state[i] === 0) continue; // Skip empty tile
      const currentRow = Math.floor(i / GRID_SIZE);
      const currentCol = i % GRID_SIZE;
      const goalRow = Math.floor(state[i] / GRID_SIZE);
      const goalCol = state[i] % GRID_SIZE;
      distance += Math.abs(currentRow - goalRow) + Math.abs(currentCol - goalCol);
    }
    return distance;
  }

  /**
   * Count number of tiles in correct position
   */
  tilesInPlace(state) {
    let count = 0;
    for (let i = 0; i < state.length; i++) {
      if (state[i] !== 0 && state[i] === GOAL_STATE[i]) count++;
    }
    return count;
  }

  // ========================
  // REWARD SYSTEM
  // ========================

  /**
   * Calculate reward for a state transition
   */
  calculateReward(state, newState) {
    if (this.isSolved(newState)) {
      return 100; // Big reward for solving
    }

    const oldDistance = this.manhattanDistance(state);
    const newDistance = this.manhattanDistance(newState);

    // Base penalty for each move
    let reward = -0.1;

    // Heuristic penalty proportional to distance from goal
    reward -= 0.01 * newDistance;

    // Bonus for reducing Manhattan distance
    if (newDistance < oldDistance) {
      reward += 0.5;
    } else if (newDistance > oldDistance) {
      reward -= 0.3;
    }

    return reward;
  }

  // ========================
  // Q-LEARNING ALGORITHM
  // ========================

  /**
   * Choose an action using epsilon-greedy policy
   */
  chooseAction(state) {
    const validActions = this.getValidActions(state);

    // Exploration: random action
    if (Math.random() < this.epsilon) {
      return validActions[Math.floor(Math.random() * validActions.length)];
    }

    // Exploitation: best known action
    let bestAction = validActions[0];
    let bestQ = -Infinity;

    for (const action of validActions) {
      const q = this.getQValue(state, action);
      if (q > bestQ) {
        bestQ = q;
        bestAction = action;
      }
    }

    return bestAction;
  }

  /**
   * Update Q-value using the Q-Learning update rule:
   * Q(s,a) = Q(s,a) + α * [r + γ * max_a'(Q(s',a')) - Q(s,a)]
   */
  updateQValue(state, action, reward, nextState) {
    const currentQ = this.getQValue(state, action);

    // Find max Q-value for next state
    const validNextActions = this.getValidActions(nextState);
    let maxNextQ = -Infinity;
    for (const nextAction of validNextActions) {
      const q = this.getQValue(nextState, nextAction);
      if (q > maxNextQ) maxNextQ = q;
    }
    if (maxNextQ === -Infinity) maxNextQ = 0;

    // Q-Learning update rule
    const newQ = currentQ + this.learningRate * (reward + this.discountFactor * maxNextQ - currentQ);
    this.setQValue(state, action, newQ);
  }

  // ========================
  // PUZZLE GENERATION
  // ========================

  /**
   * Check if a puzzle configuration is solvable
   * A puzzle is solvable if the number of inversions is even
   */
  isSolvable(state) {
    let inversions = 0;
    for (let i = 0; i < state.length; i++) {
      if (state[i] === 0) continue;
      for (let j = i + 1; j < state.length; j++) {
        if (state[j] === 0) continue;
        if (state[i] > state[j]) inversions++;
      }
    }
    return inversions % 2 === 0;
  }

  /**
   * Generate a random solvable puzzle by making random valid moves
   * from the goal state. This guarantees solvability.
   */
  generatePuzzle(shuffleMoves = 30) {
    let state = [...GOAL_STATE];

    for (let i = 0; i < shuffleMoves; i++) {
      const validActions = this.getValidActions(state);
      const action = validActions[Math.floor(Math.random() * validActions.length)];
      const newState = this.makeMove(state, action);
      if (newState) state = newState;
    }

    // Make sure it's not already solved
    if (this.isSolved(state)) {
      return this.generatePuzzle(shuffleMoves);
    }

    return state;
  }

  // ========================
  // TRAINING
  // ========================

  /**
   * Run a single training episode
   * Returns episode statistics
   */
  runEpisode(initialState = null) {
    let state = initialState || this.generatePuzzle(20 + Math.floor(Math.random() * 20));
    let totalReward = 0;
    let moves = 0;
    let solved = false;
    const visitedStates = new Set();

    for (let step = 0; step < MAX_MOVES_PER_EPISODE; step++) {
      const stateKey = this.stateToKey(state);

      // Penalize revisiting states
      if (visitedStates.has(stateKey)) {
        // Small extra penalty for cycles
      }
      visitedStates.add(stateKey);

      const action = this.chooseAction(state);
      const newState = this.makeMove(state, action);

      if (!newState) continue; // Skip invalid moves

      const reward = this.calculateReward(state, newState);
      this.updateQValue(state, action, reward, newState);

      totalReward += reward;
      moves++;
      state = newState;

      if (this.isSolved(state)) {
        solved = true;
        break;
      }
    }

    return { totalReward, moves, solved };
  }

  /**
   * Train the AI over multiple episodes
   * Returns a promise for async progress updates
   */
  async train(numEpisodes = 500, onProgress = null) {
    this.isTraining = true;
    this.trainingProgress = 0;

    const batchSize = 10; // Process in batches for UI updates
    let episodesCompleted = 0;

    for (let batch = 0; batch < Math.ceil(numEpisodes / batchSize); batch++) {
      const batchEnd = Math.min((batch + 1) * batchSize, numEpisodes);

      for (let ep = batch * batchSize; ep < batchEnd; ep++) {
        // Vary difficulty during training
        const shuffleMoves = 5 + Math.floor((ep / numEpisodes) * 35);
        const initialState = this.generatePuzzle(shuffleMoves);
        const result = this.runEpisode(initialState);

        // Update statistics
        this.stats.totalEpisodes++;
        this.stats.totalMoves += result.moves;

        if (result.solved) {
          this.stats.episodesSolved++;
          this.stats.solveTimes.push(result.moves);
          if (result.moves < this.stats.bestSolveTime) {
            this.stats.bestSolveTime = result.moves;
          }
        }

        this.stats.recentRewards.push(result.totalReward);
        if (this.stats.recentRewards.length > 100) {
          this.stats.recentRewards.shift();
        }

        this.stats.avgMovesPerEpisode = this.stats.totalMoves / this.stats.totalEpisodes;

        // Decay epsilon
        this.epsilon = Math.max(this.epsilonMin, this.epsilon * this.epsilonDecay);

        episodesCompleted++;
      }

      // Update progress
      this.trainingProgress = (episodesCompleted / numEpisodes) * 100;

      // Store training history point
      this.stats.trainingHistory.push({
        episode: episodesCompleted,
        solveRate: (this.stats.episodesSolved / this.stats.totalEpisodes) * 100,
        avgReward: this.stats.recentRewards.reduce((a, b) => a + b, 0) / this.stats.recentRewards.length,
        epsilon: this.epsilon,
      });

      if (onProgress) {
        onProgress({
          progress: this.trainingProgress,
          stats: { ...this.stats },
          epsilon: this.epsilon,
          qTableSize: this.qTable.size,
        });
      }

      // Yield to UI thread
      await new Promise(resolve => setTimeout(resolve, 0));
    }

    this.isTraining = false;
    this.trainingProgress = 100;

    return {
      stats: { ...this.stats },
      qTableSize: this.qTable.size,
      epsilon: this.epsilon,
    };
  }

  // ========================
  // HINT SYSTEM
  // ========================

  /**
   * Get the best move (hint) for a given state
   * Returns the action with highest Q-value
   */
  getHint(state) {
    const validActions = this.getValidActions(state);
    let bestAction = validActions[0];
    let bestQ = -Infinity;
    const qValues = {};

    for (const action of validActions) {
      const q = this.getQValue(state, action);
      qValues[ACTION_NAMES[action]] = q;
      if (q > bestQ) {
        bestQ = q;
        bestAction = action;
      }
    }

    // If all Q-values are 0 (untrained state), use Manhattan distance heuristic
    const allZero = Object.values(qValues).every(v => v === 0);
    if (allZero) {
      // Fallback: choose action that minimizes Manhattan distance
      let bestHeuristicAction = validActions[0];
      let bestDistance = Infinity;

      for (const action of validActions) {
        const newState = this.makeMove(state, action);
        if (newState) {
          const dist = this.manhattanDistance(newState);
          if (dist < bestDistance) {
            bestDistance = dist;
            bestHeuristicAction = action;
          }
        }
      }

      return {
        action: bestHeuristicAction,
        actionName: ACTION_NAMES[bestHeuristicAction],
        qValue: 0,
        qValues,
        isHeuristic: true,
        confidence: 'low',
      };
    }

    // Determine confidence based on Q-value magnitude
    let confidence = 'low';
    if (bestQ > 10) confidence = 'high';
    else if (bestQ > 1) confidence = 'medium';

    return {
      action: bestAction,
      actionName: ACTION_NAMES[bestAction],
      qValue: bestQ,
      qValues,
      isHeuristic: false,
      confidence,
    };
  }

  /**
   * Get Q-value heatmap for current state
   * Returns normalized Q-values for visualization
   */
  getQHeatmap(state) {
    const validActions = this.getValidActions(state);
    const heatmap = {};

    let maxQ = -Infinity;
    let minQ = Infinity;

    for (const action of validActions) {
      const q = this.getQValue(state, action);
      const newState = this.makeMove(state, action);
      if (newState) {
        const tileIdx = newState.indexOf(0); // Where empty tile moved to
        const fromIdx = state.indexOf(0);    // Where empty tile was
        // The tile that moved is now at fromIdx
        heatmap[fromIdx] = { action, q, actionName: ACTION_NAMES[action] };
        maxQ = Math.max(maxQ, q);
        minQ = Math.min(minQ, q);
      }
    }

    // Normalize
    const range = maxQ - minQ || 1;
    for (const idx in heatmap) {
      heatmap[idx].normalized = (heatmap[idx].q - minQ) / range;
    }

    return heatmap;
  }

  // ========================
  // SAVE / LOAD
  // ========================

  /**
   * Export trained model as JSON
   */
  exportModel() {
    const qTableObj = {};
    for (const [key, value] of this.qTable) {
      qTableObj[key] = value;
    }

    return JSON.stringify({
      qTable: qTableObj,
      stats: this.stats,
      epsilon: this.epsilon,
      learningRate: this.learningRate,
      discountFactor: this.discountFactor,
    });
  }

  /**
   * Import a trained model from JSON
   */
  importModel(json) {
    try {
      const data = JSON.parse(json);
      this.qTable = new Map(Object.entries(data.qTable));
      this.stats = data.stats;
      this.epsilon = data.epsilon;
      this.learningRate = data.learningRate;
      this.discountFactor = data.discountFactor;
      return true;
    } catch (e) {
      console.error('Failed to import model:', e);
      return false;
    }
  }
}

export { PuzzleAI, ACTIONS, ACTION_NAMES, GOAL_STATE, GRID_SIZE };
