import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Brain, Lightbulb, Shuffle, Trophy, BarChart3,
  ArrowUp, ArrowDown, ArrowLeft, ArrowRight,
  Play, Download, Upload, Zap, Target, TrendingUp,
  ChevronRight, Sparkles, RotateCcw, Info
} from 'lucide-react';
import { PuzzleAI, ACTIONS, ACTION_NAMES, GOAL_STATE, GRID_SIZE } from './PuzzleAI';
import './App.css';

const ai = new PuzzleAI();

function Confetti({ show }) {
  if (!show) return null;
  const colors = ['#8b5cf6','#06b6d4','#ec4899','#10b981','#f59e0b','#ef4444'];
  return (
    <div className="fixed inset-0 pointer-events-none z-50">
      {Array.from({ length: 40 }).map((_, i) => (
        <div key={i} className="confetti-piece" style={{
          left: `${Math.random()*100}%`,
          backgroundColor: colors[i % colors.length],
          borderRadius: Math.random() > 0.5 ? '50%' : '2px',
          width: `${6 + Math.random()*8}px`,
          height: `${6 + Math.random()*8}px`,
          animationDelay: `${Math.random()*2}s`,
          animationDuration: `${2+Math.random()*2}s`,
        }} />
      ))}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color = 'purple' }) {
  const colorMap = {
    purple: 'from-purple-500/20 to-purple-900/10 border-purple-500/20',
    cyan: 'from-cyan-500/20 to-cyan-900/10 border-cyan-500/20',
    green: 'from-emerald-500/20 to-emerald-900/10 border-emerald-500/20',
    amber: 'from-amber-500/20 to-amber-900/10 border-amber-500/20',
  };
  const iconColor = {
    purple: 'text-purple-400', cyan: 'text-cyan-400',
    green: 'text-emerald-400', amber: 'text-amber-400',
  };
  return (
    <div className={`bg-gradient-to-br ${colorMap[color]} border rounded-xl p-3 flex items-center gap-3`}>
      <div className={`${iconColor[color]} p-2 rounded-lg bg-black/20`}>
        <Icon size={18} />
      </div>
      <div>
        <div className="text-xs text-slate-400 uppercase tracking-wider">{label}</div>
        <div className="text-lg font-bold text-white stat-value">{value}</div>
      </div>
    </div>
  );
}

export default function App() {
  const [puzzle, setPuzzle] = useState(() => ai.generatePuzzle(25));
  const [moves, setMoves] = useState(0);
  const [isSolved, setIsSolved] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [isTraining, setIsTraining] = useState(false);
  const [trainingProgress, setTrainingProgress] = useState(0);
  const [trainingStats, setTrainingStats] = useState(null);
  const [qTableSize, setQTableSize] = useState(0);
  const [currentEpsilon, setCurrentEpsilon] = useState(0.1);
  const [hint, setHint] = useState(null);
  const [hintTile, setHintTile] = useState(null);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [heatmapData, setHeatmapData] = useState({});
  const [difficulty, setDifficulty] = useState(25);
  const [gameTime, setGameTime] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [totalGamesWon, setTotalGamesWon] = useState(0);
  const [bestMoves, setBestMoves] = useState(Infinity);
  const [trainEpisodes, setTrainEpisodes] = useState(500);
  const fileInputRef = useRef(null);
  const timerRef = useRef(null);

  // Timer
  useEffect(() => {
    if (isTimerRunning && !isSolved) {
      timerRef.current = setInterval(() => setGameTime(t => t + 1), 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [isTimerRunning, isSolved]);

  const formatTime = (s) => `${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`;

  const handleMove = useCallback((action) => {
    if (isSolved || isTraining) return;
    const newState = ai.makeMove(puzzle, action);
    if (!newState) return;
    if (!isTimerRunning) setIsTimerRunning(true);
    setPuzzle(newState);
    setMoves(m => m + 1);
    setHint(null);
    setHintTile(null);
    if (showHeatmap) setHeatmapData(ai.getQHeatmap(newState));
    if (ai.isSolved(newState)) {
      setIsSolved(true);
      setShowConfetti(true);
      setIsTimerRunning(false);
      setTotalGamesWon(g => g + 1);
      if (moves + 1 < bestMoves) setBestMoves(moves + 1);
      setTimeout(() => setShowConfetti(false), 4000);
    }
  }, [puzzle, isSolved, isTraining, isTimerRunning, showHeatmap, moves, bestMoves]);

  // Keyboard controls
  useEffect(() => {
    const handler = (e) => {
      const map = { ArrowUp: ACTIONS.UP, ArrowDown: ACTIONS.DOWN, ArrowLeft: ACTIONS.LEFT, ArrowRight: ACTIONS.RIGHT };
      if (map[e.key] !== undefined) { e.preventDefault(); handleMove(map[e.key]); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleMove]);

  const newGame = () => {
    setPuzzle(ai.generatePuzzle(difficulty));
    setMoves(0); setIsSolved(false); setShowConfetti(false);
    setHint(null); setHintTile(null); setGameTime(0); setIsTimerRunning(false);
    setHeatmapData({}); setShowHeatmap(false);
  };

  const startTraining = async () => {
    setIsTraining(true); setTrainingProgress(0);
    const result = await ai.train(trainEpisodes, (p) => {
      setTrainingProgress(p.progress);
      setTrainingStats(p.stats);
      setQTableSize(p.qTableSize);
      setCurrentEpsilon(p.epsilon);
    });
    setTrainingStats(result.stats);
    setQTableSize(result.qTableSize);
    setCurrentEpsilon(result.epsilon);
    setIsTraining(false);
  };

  const getHint = () => {
    if (isSolved) return;
    const h = ai.getHint(puzzle);
    setHint(h);
    // Find which tile would move
    const newState = ai.makeMove(puzzle, h.action);
    if (newState) {
      const emptyIdx = puzzle.indexOf(0);
      setHintTile(emptyIdx);
    }
  };

  const applyHint = () => {
    if (!hint) return;
    handleMove(hint.action);
  };

  const toggleHeatmap = () => {
    const next = !showHeatmap;
    setShowHeatmap(next);
    if (next) setHeatmapData(ai.getQHeatmap(puzzle));
    else setHeatmapData({});
  };

  const exportModel = () => {
    const data = ai.exportModel();
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'puzzle-ai-model.json'; a.click();
    URL.revokeObjectURL(url);
  };

  const importModel = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ai.importModel(ev.target.result)) {
        setTrainingStats({ ...ai.stats });
        setQTableSize(ai.qTable.size);
        setCurrentEpsilon(ai.epsilon);
      }
    };
    reader.readAsText(file);
  };

  const getTileColor = (val, idx) => {
    if (val === 0) return '';
    if (showHeatmap && heatmapData[idx]) {
      const n = heatmapData[idx].normalized;
      if (n > 0.66) return 'q-heat-high';
      if (n > 0.33) return 'q-heat-medium';
      return 'q-heat-low';
    }
    if (val === GOAL_STATE[idx]) return 'tile-correct';
    return '';
  };

  const manhattan = ai.manhattanDistance(puzzle);
  const tilesCorrect = ai.tilesInPlace(puzzle);
  const solveRate = trainingStats ? ((trainingStats.episodesSolved / trainingStats.totalEpisodes) * 100).toFixed(1) : '0';

  return (
    <div className="min-h-screen p-4 md:p-8">
      <Confetti show={showConfetti} />

      {/* Header */}
      <header className="text-center mb-8">
        <div className="inline-flex items-center gap-3 mb-2">
          <div className="p-2 rounded-xl bg-gradient-to-br from-purple-500 to-cyan-500">
            <Brain className="text-white" size={28} />
          </div>
          <h1 className="text-3xl md:text-4xl font-extrabold bg-gradient-to-r from-purple-400 via-cyan-400 to-pink-400 bg-clip-text text-transparent">
            AI Puzzle Master
          </h1>
        </div>
        <p className="text-slate-400 text-sm">Q-Learning powered 8-Puzzle • Train the AI, then let it guide you</p>
      </header>

      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* LEFT PANEL - Training */}
        <div className="space-y-4">
          <div className="glass-card p-5">
            <h2 className="text-lg font-bold text-purple-300 flex items-center gap-2 mb-4">
              <Brain size={20} /> AI Training Center
            </h2>

            <div className="space-y-3 mb-4">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Episodes</label>
                <div className="flex gap-2">
                  {[500, 1000, 2000].map(n => (
                    <button key={n} onClick={() => setTrainEpisodes(n)} disabled={isTraining}
                      className={`flex-1 py-1.5 rounded-lg text-sm font-medium transition-all ${trainEpisodes === n ? 'bg-purple-600 text-white' : 'bg-slate-700/50 text-slate-300 hover:bg-slate-600/50'}`}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button onClick={startTraining} disabled={isTraining}
              className="glow-btn w-full py-3 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-600 text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50 hover:brightness-110 transition-all">
              {isTraining ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Training...</> : <><Play size={16} /> Start Training</>}
            </button>

            {/* Progress Bar */}
            {(isTraining || trainingProgress > 0) && (
              <div className="mt-4">
                <div className="flex justify-between text-xs text-slate-400 mb-1">
                  <span>Progress</span><span>{trainingProgress.toFixed(1)}%</span>
                </div>
                <div className="h-2.5 bg-slate-800 rounded-full overflow-hidden">
                  <div className="progress-bar-fill h-full rounded-full" style={{ width: `${trainingProgress}%` }} />
                </div>
              </div>
            )}

            {/* Training Stats */}
            {trainingStats && (
              <div className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between text-slate-300">
                  <span className="text-slate-500">Episodes</span>
                  <span className="font-mono">{trainingStats.totalEpisodes}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span className="text-slate-500">Solved</span>
                  <span className="font-mono text-emerald-400">{solveRate}%</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span className="text-slate-500">Avg Moves</span>
                  <span className="font-mono">{trainingStats.avgMovesPerEpisode.toFixed(1)}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span className="text-slate-500">Best Solve</span>
                  <span className="font-mono text-cyan-400">{trainingStats.bestSolveTime === Infinity ? '-' : trainingStats.bestSolveTime}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span className="text-slate-500">Q-Table Size</span>
                  <span className="font-mono">{qTableSize.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span className="text-slate-500">Epsilon</span>
                  <span className="font-mono text-amber-400">{currentEpsilon.toFixed(4)}</span>
                </div>
              </div>
            )}
          </div>

          {/* Save/Load */}
          <div className="glass-card p-4">
            <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
              <Zap size={14} className="text-amber-400" /> Model Management
            </h3>
            <div className="flex gap-2">
              <button onClick={exportModel} className="flex-1 py-2 rounded-lg bg-slate-700/50 text-slate-300 text-xs font-medium hover:bg-slate-600/50 transition-all flex items-center justify-center gap-1.5">
                <Download size={14} /> Save
              </button>
              <button onClick={() => fileInputRef.current?.click()} className="flex-1 py-2 rounded-lg bg-slate-700/50 text-slate-300 text-xs font-medium hover:bg-slate-600/50 transition-all flex items-center justify-center gap-1.5">
                <Upload size={14} /> Load
              </button>
              <input ref={fileInputRef} type="file" accept=".json" onChange={importModel} className="hidden" />
            </div>
          </div>
        </div>

        {/* CENTER - Game Board */}
        <div className="space-y-4">
          <div className={`glass-card-cyan p-5 ${isSolved ? 'win-animation' : ''}`}>
            {/* Game Info Bar */}
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Target size={16} className="text-cyan-400" />
                <span className="text-sm font-medium text-slate-300">Moves: <span className="text-cyan-300 font-bold text-lg">{moves}</span></span>
              </div>
              <div className="text-sm font-mono text-slate-400">{formatTime(gameTime)}</div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">Distance: {manhattan}</span>
              </div>
            </div>

            {/* Puzzle Grid */}
            <div className="grid grid-cols-3 gap-2.5 max-w-[320px] mx-auto mb-4">
              {puzzle.map((val, idx) => (
                <div key={idx}
                  className={`puzzle-tile aspect-square ${val === 0 ? 'empty-tile' : ''} ${getTileColor(val, idx)} ${hintTile === idx ? 'hint-active' : ''}`}
                  style={val !== 0 ? {
                    background: 'linear-gradient(135deg, rgba(30,41,59,0.9), rgba(51,65,85,0.7))',
                    color: val === GOAL_STATE[idx] ? '#10b981' : '#e2e8f0',
                  } : {}}
                  onClick={() => {
                    // Click to swap with empty if adjacent
                    const emptyIdx = puzzle.indexOf(0);
                    const eRow = Math.floor(emptyIdx / 3), eCol = emptyIdx % 3;
                    const tRow = Math.floor(idx / 3), tCol = idx % 3;
                    const diff = Math.abs(eRow - tRow) + Math.abs(eCol - tCol);
                    if (diff === 1) {
                      if (tRow < eRow) handleMove(ACTIONS.UP);
                      else if (tRow > eRow) handleMove(ACTIONS.DOWN);
                      else if (tCol < eCol) handleMove(ACTIONS.LEFT);
                      else handleMove(ACTIONS.RIGHT);
                    }
                  }}>
                  {val !== 0 && val}
                  {showHeatmap && heatmapData[idx] && val !== 0 && (
                    <span className="absolute bottom-0.5 right-1 text-[9px] font-mono text-slate-400">
                      {heatmapData[idx].q.toFixed(1)}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Win Message */}
            {isSolved && (
              <div className="text-center py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 border border-emerald-500/30 mb-4">
                <Trophy className="inline text-yellow-400 mb-1" size={24} />
                <p className="text-emerald-300 font-bold">🎉 Puzzle Solved!</p>
                <p className="text-xs text-slate-400">Completed in {moves} moves • {formatTime(gameTime)}</p>
              </div>
            )}

            {/* Arrow Controls */}
            <div className="flex flex-col items-center gap-1.5 mb-4">
              <button onClick={() => handleMove(ACTIONS.UP)} className="p-2.5 rounded-xl bg-slate-700/50 hover:bg-purple-600/40 transition-all text-slate-300 hover:text-white">
                <ArrowUp size={20} />
              </button>
              <div className="flex gap-1.5">
                <button onClick={() => handleMove(ACTIONS.LEFT)} className="p-2.5 rounded-xl bg-slate-700/50 hover:bg-purple-600/40 transition-all text-slate-300 hover:text-white">
                  <ArrowLeft size={20} />
                </button>
                <button onClick={() => handleMove(ACTIONS.DOWN)} className="p-2.5 rounded-xl bg-slate-700/50 hover:bg-purple-600/40 transition-all text-slate-300 hover:text-white">
                  <ArrowDown size={20} />
                </button>
                <button onClick={() => handleMove(ACTIONS.RIGHT)} className="p-2.5 rounded-xl bg-slate-700/50 hover:bg-purple-600/40 transition-all text-slate-300 hover:text-white">
                  <ArrowRight size={20} />
                </button>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-2">
              <button onClick={newGame} className="py-2.5 rounded-xl bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 text-sm font-medium transition-all flex items-center justify-center gap-1.5">
                <Shuffle size={14} /> New Puzzle
              </button>
              <button onClick={getHint} disabled={isSolved}
                className="py-2.5 rounded-xl bg-gradient-to-r from-purple-600/80 to-cyan-600/80 hover:brightness-110 text-white text-sm font-medium transition-all flex items-center justify-center gap-1.5 disabled:opacity-40">
                <Lightbulb size={14} /> Get Hint
              </button>
            </div>
          </div>

          {/* Difficulty */}
          <div className="glass-card p-4">
            <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
              <Sparkles size={14} className="text-pink-400" /> Difficulty
            </h3>
            <div className="flex gap-2">
              {[{l:'Easy',v:10},{l:'Medium',v:25},{l:'Hard',v:50},{l:'Expert',v:100}].map(d => (
                <button key={d.v} onClick={() => { setDifficulty(d.v); }}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${difficulty === d.v ? 'bg-pink-600 text-white' : 'bg-slate-700/50 text-slate-400 hover:bg-slate-600/50'}`}>
                  {d.l}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT PANEL - Stats & Hint */}
        <div className="space-y-4">
          {/* Game Stats */}
          <div className="grid grid-cols-2 gap-3">
            <StatCard icon={Trophy} label="Games Won" value={totalGamesWon} color="green" />
            <StatCard icon={Target} label="Best Moves" value={bestMoves === Infinity ? '-' : bestMoves} color="cyan" />
            <StatCard icon={BarChart3} label="Tiles Correct" value={`${tilesCorrect}/8`} color="purple" />
            <StatCard icon={TrendingUp} label="Manhattan" value={manhattan} color="amber" />
          </div>

          {/* Hint Panel */}
          {hint && (
            <div className="glass-card p-4">
              <h3 className="text-sm font-bold text-purple-300 flex items-center gap-2 mb-3">
                <Lightbulb size={16} className="text-yellow-400" /> AI Suggestion
              </h3>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 text-xs">Suggested Move</span>
                  <span className="px-3 py-1 rounded-full bg-purple-600/30 text-purple-300 text-sm font-bold">{hint.actionName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 text-xs">Q-Value</span>
                  <span className="text-cyan-300 font-mono text-sm">{hint.qValue.toFixed(4)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 text-xs">Confidence</span>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${hint.confidence === 'high' ? 'bg-emerald-500/20 text-emerald-400' : hint.confidence === 'medium' ? 'bg-amber-500/20 text-amber-400' : 'bg-red-500/20 text-red-400'}`}>
                    {hint.confidence.toUpperCase()}
                  </span>
                </div>
                {hint.isHeuristic && (
                  <div className="text-[10px] text-amber-500/80 flex items-center gap-1 mt-1">
                    <Info size={10} /> Using heuristic fallback (untrained state)
                  </div>
                )}
                <button onClick={applyHint}
                  className="w-full mt-2 py-2 rounded-lg bg-gradient-to-r from-purple-600 to-pink-600 text-white text-sm font-medium hover:brightness-110 transition-all flex items-center justify-center gap-1.5">
                  <ChevronRight size={14} /> Apply Hint
                </button>
              </div>

              {/* Q-Values for all actions */}
              <div className="mt-3 pt-3 border-t border-slate-700/50">
                <span className="text-[10px] text-slate-500 uppercase tracking-wider">Q-Values by Action</span>
                <div className="grid grid-cols-2 gap-1.5 mt-2">
                  {Object.entries(hint.qValues).map(([action, q]) => (
                    <div key={action} className={`px-2 py-1 rounded-md text-xs font-mono flex justify-between ${action === hint.actionName ? 'bg-purple-600/20 text-purple-300' : 'bg-slate-800/50 text-slate-400'}`}>
                      <span>{action}</span><span>{q.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Heatmap Toggle */}
          <div className="glass-card p-4">
            <button onClick={toggleHeatmap}
              className={`w-full py-2.5 rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-2 ${showHeatmap ? 'bg-cyan-600/30 text-cyan-300 border border-cyan-500/30' : 'bg-slate-700/50 text-slate-400 hover:bg-slate-600/50'}`}>
              <BarChart3 size={14} /> {showHeatmap ? 'Hide' : 'Show'} Q-Value Heatmap
            </button>
            {showHeatmap && (
              <div className="mt-3 flex gap-2 text-[10px]">
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-emerald-500/40" /> High</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-amber-500/40" /> Medium</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-500/40" /> Low</span>
              </div>
            )}
          </div>

          {/* Learning Info */}
          <div className="glass-card p-4">
            <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2 mb-3">
              <Info size={14} className="text-blue-400" /> How Q-Learning Works
            </h3>
            <div className="text-[11px] text-slate-500 space-y-1.5 leading-relaxed">
              <p><strong className="text-slate-400">Q(s,a)</strong> = expected future reward for taking action <em>a</em> in state <em>s</em></p>
              <p><strong className="text-slate-400">Update Rule:</strong> Q(s,a) ← Q(s,a) + α[r + γ·max Q(s',a') - Q(s,a)]</p>
              <p><strong className="text-slate-400">ε-greedy:</strong> Explore random moves (ε) vs exploit best known (1-ε)</p>
              <p><strong className="text-slate-400">Reward:</strong> +100 solve, -0.1/move, bonus for reducing Manhattan distance</p>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="text-center mt-10 text-xs text-slate-600">
        Built with React + Q-Learning • Use arrow keys or click tiles to play
      </footer>
    </div>
  );
}
