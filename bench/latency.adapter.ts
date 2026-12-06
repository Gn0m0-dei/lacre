export const writeOutput = (text: string) => {
  process.stdout.write(text)
}

export const runtimeVersion = () => process.version
