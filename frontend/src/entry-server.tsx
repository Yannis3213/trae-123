import { createStartServer } from '@tanstack/react-start/server'
import { getRouterManifest } from '@tanstack/react-start/router-manifest'
import { createRouter } from './router'

export default createStartServer({
  createRouter,
  getRouterManifest,
})
