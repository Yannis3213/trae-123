<script>
  import { goto } from '$app/navigation';
  import { user } from '$lib/stores';
  import { onMount } from 'svelte';

  onMount(async () => {
    const u = await user.fetchCurrent();
    if (u) {
      goto('/applications');
    } else {
      goto('/login');
    }
  });
</script>

<div style="display:flex;align-items:center;justify-content:center;height:100vh;">
  加载中...
</div>
