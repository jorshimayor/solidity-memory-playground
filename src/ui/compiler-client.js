// Talk to the compiler worker: one request at a time, with timeouts and cancellation.

// The first run downloads the compiler, so a slow connection gets longer than the code does.
const DOWNLOAD_TIMEOUT = 180_000
const RUN_TIMEOUT = 30_000

export class CompilerClient {
  #worker
  #timer
  #pending
  #requestId = 0

  /** @type {'idle' | 'loading' | 'running'} */
  phase = 'idle'

  get isBusy() {
    return this.phase !== 'idle'
  }

  /**
   * Compile and run a contract.
   *
   * @param {{source: string, args: string[], signature: string}} request
   * @param {() => void} onProgress Called when `phase` changes during the request.
   * @returns {Promise<{trace: object} | {inputs: object[]} | {error: string} | undefined>}
   *   Resolves to `undefined` if the request is cancelled.
   */
  run(request, onProgress) {
    this.cancel()
    const id = this.#requestId
    this.phase = 'running'

    return new Promise((resolve) => {
      this.#pending = resolve
      try {
        this.#worker ??= new Worker('./worker.js')
        this.#worker.onmessage = ({ data }) => {
          if (data.id !== id) return
          if (!data.phase) {
            this.#settle(data)
            return
          }
          this.phase = data.phase
          this.#startTimer()
          onProgress()
        }
        this.#worker.onerror = () =>
          this.#abort('The in-browser compiler could not start. Reload the page to try again.')
        this.#worker.postMessage({ id, ...request })
        this.#startTimer()
      } catch (error) {
        this.#settle({ error: error.message })
      }
    })
  }

  /** Drop the current request. A worker cannot be interrupted, so a busy one is replaced. */
  cancel() {
    if (this.isBusy) this.#stopWorker()
    this.#settle(undefined)
    this.#requestId++
  }

  #startTimer() {
    clearTimeout(this.#timer)
    const isLoading = this.phase === 'loading'
    const message = isLoading
      ? 'The compiler download took too long. Check your connection and run again.'
      : 'Compilation timed out. Try a shorter function or fewer iterations.'
    this.#timer = setTimeout(() => this.#abort(message), isLoading ? DOWNLOAD_TIMEOUT : RUN_TIMEOUT)
  }

  #stopWorker() {
    this.#worker?.terminate()
    this.#worker = undefined
  }

  #abort(error) {
    this.#stopWorker()
    this.#settle({ error })
  }

  #settle(result) {
    clearTimeout(this.#timer)
    this.phase = 'idle'
    this.#pending?.(result)
    this.#pending = undefined
  }
}
