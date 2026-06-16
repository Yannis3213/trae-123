import { STAGE_OPTIONS } from '../utils/constants';

export default function StageTimeline({ currentStage }) {
  const stages = STAGE_OPTIONS.map(s => s.value);
  const currentIndex = stages.indexOf(currentStage);

  return (
    <div className="stage-timeline">
      {stages.map((stage, idx) => {
        const isActive = idx === currentIndex;
        const isCompleted = idx < currentIndex;
        return (
          <div key={stage} className={`stage-item ${isActive ? 'active' : ''} ${isCompleted ? 'completed' : ''}`}>
            <div className="stage-dot">{isCompleted ? '✓' : idx + 1}</div>
            <div className="stage-label">{stage}</div>
          </div>
        );
      })}
    </div>
  );
}
