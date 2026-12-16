export class Metrics {
  fps = 0
  frameMs = 0
  cpuMs = 0
  calls = 0
  triangles = 0
  renderer = ''
  frames = 0
  steps = 0
  stalls = 0
  private start = 0
  private sampleFrames = 0
  private cpuTotal = 0

  record(now: number, cpuTime: number, dt: number, steps: number) {
    this.frames++
    this.steps += steps
    if (!this.start || !dt) {
      this.start = now
      this.sampleFrames = this.cpuTotal = 0
      return
    }
    this.sampleFrames++
    this.cpuTotal += cpuTime
    if (dt > .1) this.stalls++
    const elapsed = now - this.start
    if (elapsed < 500) return
    this.fps = this.sampleFrames * 1000 / elapsed
    this.frameMs = elapsed / this.sampleFrames
    this.cpuMs = this.cpuTotal / this.sampleFrames
    this.cpuTotal = this.sampleFrames = 0
    this.start = now
  }

  resetWindow() {
    this.start = this.sampleFrames = this.cpuTotal = 0
  }
}
