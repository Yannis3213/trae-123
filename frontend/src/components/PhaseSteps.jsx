import { Check, FileSearch, ClipboardCheck, ShieldCheck } from 'lucide-react';

const phases = [
  { key: 'analysis', label: '客诉分析', icon: FileSearch, description: '问题调查与分析' },
  { key: '8d_correction', label: '8D整改', icon: ClipboardCheck, description: '制定整改措施' },
  { key: 'recurrence_verification', label: '复发验证', icon: ShieldCheck, description: '验证整改效果' },
];

export default function PhaseSteps({ currentPhase, completedPhases = [], onPhaseChange, disabled = false }) {
  const getStepStatus = (phaseKey) => {
    if (completedPhases.includes(phaseKey)) return 'completed';
    if (phaseKey === currentPhase) return 'active';
    return 'pending';
  };

  const handlePhaseClick = (phaseKey) => {
    if (disabled || !onPhaseChange) return;
    const status = getStepStatus(phaseKey);
    if (status === 'completed' || status === 'active') {
      onPhaseChange(phaseKey);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
      <div className="flex items-center justify-between">
        {phases.map((phase, index) => {
          const status = getStepStatus(phase.key);
          const Icon = phase.icon;
          const isLast = index === phases.length - 1;
          const isClickable = !disabled && onPhaseChange && (status === 'completed' || status === 'active');

          return (
            <div key={phase.key} className="flex-1 flex items-center">
              <div
                className={`flex flex-col items-center relative flex-1 ${isClickable ? 'cursor-pointer' : ''}`}
                onClick={() => handlePhaseClick(phase.key)}
              >
                <div
                  className={`w-14 h-14 rounded-full flex items-center justify-center border-4 transition-all duration-300 ${
                    status === 'completed'
                      ? 'bg-success border-success text-white shadow-lg shadow-success/30'
                      : status === 'active'
                      ? 'bg-primary-600 border-primary-600 text-white shadow-lg shadow-primary-600/30 scale-110'
                      : 'bg-white border-gray-300 text-gray-400'
                  } ${isClickable ? 'hover:scale-105' : ''}`}
                >
                  {status === 'completed' ? (
                    <Check size={24} strokeWidth={3} />
                  ) : (
                    <Icon size={24} />
                  )}
                </div>

                <div className="mt-3 text-center">
                  <div
                    className={`text-sm font-semibold ${
                      status === 'active'
                        ? 'text-primary-600'
                        : status === 'completed'
                        ? 'text-success'
                        : 'text-gray-400'
                    }`}
                  >
                    {phase.label}
                  </div>
                  <div className="text-xs text-gray-400 mt-0.5">
                    {phase.description}
                  </div>
                </div>

                <div
                  className={`absolute top-7 left-1/2 w-full h-0.5 -translate-y-1/2 z-0 ${
                    status === 'completed' ? 'bg-success' : 'bg-gray-200'
                  }`}
                  style={{
                    left: 'calc(50% + 3.5rem)',
                    width: 'calc(100% - 7rem)',
                  }}
                />
              </div>

              {isLast && (
                <div className="w-0 flex-shrink-0" />
              )}
            </div>
          );
        })}
      </div>

      <div className="flex justify-between mt-6 px-10">
        {phases.map((phase, index) => (
          <div
            key={phase.key}
            className="text-xs text-gray-500 flex items-center space-x-1"
          >
            <span className="w-4 h-4 rounded-full bg-gray-100 flex items-center justify-center text-xs font-medium text-gray-500">
              {index + 1}
            </span>
            <span>阶段 {index + 1}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
