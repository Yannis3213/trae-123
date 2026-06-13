<script lang="ts">
  import { User, ChevronDown } from 'lucide-svelte';
  import { currentUser } from '$lib/stores/auth';
  import { ROLE_LABELS } from '$lib/types';

  let open = $state(false);

  const roles = [
    { id: 'u1', name: '张监理', role: 'registrar' as const },
    { id: 'u2', name: '李主管', role: 'reviewer' as const },
    { id: 'u3', name: '王总监', role: 'approver' as const },
  ];

  function select(role: typeof roles[number]) {
    $currentUser = { id: role.id, name: `${role.name}（${ROLE_LABELS[role.role]}）`, role: role.role };
    open = false;
  }

  function toggle() {
    open = !open;
  }

  function handleClickOutside(e: MouseEvent) {
    if (open && !(e.target as HTMLElement).closest('.role-switcher')) {
      open = false;
    }
  }
</script>

<svelte:window onclick={handleClickOutside} />

<div class="role-switcher relative">
  <button
    onclick={toggle}
    class="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 transition-colors text-sm font-medium text-slate-700"
  >
    <User size={16} />
    <span>{$currentUser.name}</span>
    <ChevronDown size={14} class="transition-transform {open ? 'rotate-180' : ''}" />
  </button>

  {#if open}
    <div class="absolute right-0 mt-1 w-56 bg-white rounded-lg shadow-lg border border-slate-200 py-1 z-50">
      {#each roles as role}
        <button
          onclick={() => select(role)}
          class="w-full text-left px-4 py-2.5 text-sm hover:bg-slate-50 transition-colors flex items-center justify-between {role.id === $currentUser.id ? 'bg-amber-50 text-amber-700' : 'text-slate-700'}"
        >
          <span>{role.name}</span>
          <span class="text-xs text-slate-400">{ROLE_LABELS[role.role]}</span>
        </button>
      {/each}
    </div>
  {/if}
</div>
