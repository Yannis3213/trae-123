import type { Component, ParentComponent } from 'solid-js';

interface TimelineProps {
  items: TimelineItem[];
}

interface TimelineItem {
  title: string;
  description?: string;
  time?: string;
  status?: 'done' | 'current' | 'pending';
  extra?: string;
}

const Timeline: Component<TimelineProps> = (props) => {
  const statusColors: Record<string, string> = {
    done: 'bg-green-500',
    current: 'bg-blue-500',
    pending: 'bg-gray-300',
  };

  return (
    <div class="flow-root">
      <ul class="-mb-8">
        {props.items.map((item, index) => (
          <li>
            <div class="relative pb-8">
              {index < props.items.length - 1 && (
                <span 
                  class="absolute top-4 left-4 -ml-px h-full w-0.5 bg-gray-200" 
                  aria-hidden="true"
                ></span>
              )}
              <div class="relative flex space-x-3">
                <div>
                  <span class={`h-8 w-8 rounded-full flex items-center justify-center ring-8 ring-white ${statusColors[item.status || 'done']}`}>
                    {item.status === 'done' ? (
                      <svg class="h-5 w-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                        <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd" />
                      </svg>
                    ) : item.status === 'current' ? (
                      <svg class="h-5 w-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                        <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clip-rule="evenodd" />
                      </svg>
                    ) : (
                      <svg class="h-5 w-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                        <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clip-rule="evenodd" />
                      </svg>
                    )}
                  </span>
                </div>
                <div class="flex-1 min-w-0 pt-1.5">
                  <div class="flex justify-between">
                    <p class="text-sm font-medium text-gray-900">{item.title}</p>
                    {item.time && (
                      <p class="text-sm text-gray-500">{item.time}</p>
                    )}
                  </div>
                  {item.description && (
                    <p class="mt-1 text-sm text-gray-600">{item.description}</p>
                  )}
                  {item.extra && (
                    <p class="mt-1 text-xs text-gray-500">{item.extra}</p>
                  )}
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default Timeline;
export type { TimelineItem };
