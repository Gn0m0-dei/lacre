import { arch, cpus, type } from 'node:os'

export const writeOutput = (text: string) => {
  process.stdout.write(text)
}

export const machineLabels = () => {
  const [firstCpu] = cpus()
  return [firstCpu?.model ?? arch(), type(), `Node ${process.version}`]
}
