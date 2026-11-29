import type { NextConfig } from 'next'
import './src/config/env'

// TODO(step 7): Add the core sign-in redirect under (auth) and the /sites page.
const nextConfig: NextConfig = { agentRules: false }

export default nextConfig
