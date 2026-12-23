import { readConfig } from './config.ts'
import { createSimulator } from './server.ts'

const config = readConfig(process.env)

createSimulator(config).listen(config.port, () => {
    console.log(`Supplier simulator listens on port ${config.port}`)
})

// Nothing needs saving, so stop at once instead of waiting for slow answers.
process.on('SIGTERM', () => process.exit(0))
process.on('SIGINT', () => process.exit(0))
