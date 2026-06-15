import { createSignal, createEffect, type Component } from 'solid-js';
import { useParams, useNavigate, A } from '@solidjs/router';
import { Layout } from '@/components/Layout';
import { EventDetail } from '@/components/EventDetail';
import { ActionModal } from '@/components/ActionModal';
import { api } from '@/lib/api';
import type { EventItem, ActionData } from '@/lib/types';

const EventDetailPage: Component = () => {
  const params = useParams();
  const navigate = useNavigate();
  const [event, setEvent] = createSignal<EventItem | null>(null);
  const [loading, setLoading] = createSignal(false);
  const [modalOpen, setModalOpen] = createSignal(false);
  const [modalAction, setModalAction] = createSignal('');
  const [error, setError] = createSignal('');

  createEffect(async () => {
    await loadEvent();
  });

  const loadEvent = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.getEvent(params.id);
      if (response.code === 200 && response.data) {
        setEvent(response.data);
      } else {
        setError(response.message || '加载失败');
      }
    } catch {
      setError('加载失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  const handleAction = (action: string) => {
    setModalAction(action);
    setModalOpen(true);
  };

  const handleConfirmAction = async (data: ActionData) => {
    if (!event()) return;

    try {
      const action = modalAction();
      const response = await api.updateEventStatus(event()!.id, action, data);
      if (response.code === 200 && response.data) {
        setEvent(response.data);
        alert('操作成功');
      } else {
        alert(response.message || '操作失败');
      }
    } catch {
      alert('操作失败，请重试');
    }
  };

  if (loading()) {
    return (
      <Layout>
        <div class="text-center py-12">
          <div class="animate-spin w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full mx-auto mb-4" />
          <div class="text-gray-600">加载中...</div>
        </div>
      </Layout>
    );
  }

  if (error() || !event()) {
    return (
      <Layout>
        <div class="text-center py-12">
          <div class="text-red-500 text-5xl mb-4">⚠️</div>
          <div class="text-gray-600 mb-4">{error() || '事件单不存在'}</div>
          <A href="/events" class="btn-primary">
            返回列表
          </A>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div class="space-y-4">
        <div class="flex items-center gap-3">
          <button onClick={() => navigate('/events')} class="text-gray-500 hover:text-gray-700">
            ← 返回列表
          </button>
        </div>

        <EventDetail event={event()!} onAction={handleAction} />
      </div>

      <ActionModal
        open={modalOpen()}
        action={modalAction()}
        event={event() || undefined}
        onClose={() => setModalOpen(false)}
        onConfirm={handleConfirmAction}
      />
    </Layout>
  );
};

export default EventDetailPage;
