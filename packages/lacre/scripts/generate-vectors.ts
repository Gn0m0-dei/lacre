import { buildVectorFile } from './build-vectors.js'
import { writeVectorFile } from './vectors.adapter.js'

writeVectorFile(await buildVectorFile())
