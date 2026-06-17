import adapter from '@sveltejs/adapter-static';
import path from 'path';

export default {
  kit: {
    adapter: adapter({
      fallback: 'index.html'
    }),
    alias: {
      $lib: 'src/lib',
      '$lib/*': 'src/lib/*',
      $stores: 'src/stores',
      '$stores/*': 'src/stores/*'
    }
  }
};
