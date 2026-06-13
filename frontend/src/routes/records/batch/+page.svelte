<script>
  import { onMount } from 'svelte';
  import { auth } from '$lib/stores/auth';
  import { goto } from '$app/navigation';
  import BatchProcess from '$lib/components/BatchProcess.svelte';

  onMount(() => {
    if (!$auth.isAuthenticated) {
      goto('/login');
    }
  });
</script>

<BatchProcess />
