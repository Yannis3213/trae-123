<script lang="ts">
  import { page } from '$app/stores';
  import { userStore } from '$lib/store/user';

  export let collapsed = false;

  const menuItems = [
    {
      path: '/registration',
      label: '理赔案件登记',
      icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2',
      roles: ['REGISTRAR', 'AUDITOR', 'REVIEWER']
    },
    {
      path: '/audit',
      label: '过程核验',
      icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
      roles: ['AUDITOR', 'REVIEWER']
    },
    {
      path: '/review',
      label: '复核归档',
      icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
      roles: ['REVIEWER']
    },
    {
      path: '/warning',
      label: '到期预警队列',
      icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
      roles: ['REGISTRAR', 'AUDITOR', 'REVIEWER']
    }
  ];

  $: visibleItems = menuItems.filter(item => 
    item.roles.includes($userStore?.role || 'REGISTRAR')
  );
</script>

<aside class="bg-white border-r border-gray-200 transition-all duration-300 flex-shrink-0 {
  collapsed ? 'w-16' : 'w-60'
}">
  <nav class="py-4 px-2">
    <ul class="space-y-1">
      {#each visibleItems as item}
        <li>
          <a
            href={item.path}
            class="flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors {
              $page.url.pathname.startsWith(item.path)
                ? 'bg-primary-100 text-primary-700 font-medium'
                : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
            }"
          >
            <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d={item.icon} />
            </svg>
            {#if !collapsed}
              <span>{item.label}</span>
            {/if}
          </a>
        </li>
      {/each}
    </ul>
  </nav>
</aside>
