<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { loadCurrentUser } from '$lib/stores';

  onMount(() => {
    const user = loadCurrentUser();
    if (user) {
      goto('/reservations');
    } else {
      goto('/login');
    }
  });
</script>

<div style="padding:40px;text-align:center;">正在跳转...</div>
