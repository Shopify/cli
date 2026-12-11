import '@shopify/shopify-app-react-router/adapters/node'
import {ApiVersion, AppDistribution, shopifyApp} from '@shopify/shopify-app-react-router/server'
import {MemorySessionStorage} from '@shopify/shopify-app-session-storage-memory'

const shopify = shopifyApp({
  apiKey: process.env.SHOPIFY_API_KEY,
  apiSecretKey: process.env.SHOPIFY_API_SECRET || '',
  apiVersion: ApiVersion.October26,
  scopes: process.env.SCOPES?.split(','),
  appUrl: process.env.SHOPIFY_APP_URL || '',
  authPathPrefix: '/auth',
  sessionStorage: new MemorySessionStorage(),
  distribution: AppDistribution.AppStore,
})

export default shopify
export const authenticate = shopify.authenticate
