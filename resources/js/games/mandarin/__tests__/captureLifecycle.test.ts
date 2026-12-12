// #97 design experiment only. Fake tracks, synthetic samples and a synchronous
// playback stop. No browser permission, recording, persisted state or grading.
type Track = { stop: () => void }
type Audio = {
  unlock: () => void
  silence: () => void
  play: (source: 'model' | Uint8Array) => void
}

function comparison(audio: Audio) {
  let pending: symbol | null = null
  let tracks: Track[] = []
  let clip: Uint8Array | null = null

  function release() {
    for (const track of tracks) track.stop()
    tracks = []
  }

  function discard() {
    pending = null
    release()
    audio.silence()
    clip?.fill(0)
    clip = null
  }

  return {
    discard,
    async tap(request: () => Promise<Track[]>) {
      if (pending || tracks.length) return 'busy'
      discard()
      const attempt = Symbol()
      pending = attempt
      try {
        audio.unlock()
        const granted = await request()
        if (pending !== attempt) {
          for (const track of granted) track.stop()
          return 'cancelled'
        }
        if (!granted.length) return 'unavailable'
        tracks = granted
        return (samples: Uint8Array) => {
          if (tracks !== granted) {
            samples.fill(0)
            return
          }
          release()
          clip = samples
        }
      } catch {
        return pending === attempt ? 'unavailable' : 'cancelled'
      } finally {
        if (pending === attempt) pending = null
      }
    },
    play(which: 'model' | 'replay') {
      if (pending || tracks.length) return
      const source = which === 'model' ? 'model' : clip
      if (source) {
        audio.silence()
        audio.play(source)
      }
    },
  }
}

function setup() {
  const audio = { unlock: jest.fn(), silence: jest.fn(), play: jest.fn() }
  return { audio, session: comparison(audio) }
}

it('allows model playback and retry after a refused request', async () => {
  const { audio, session } = setup()
  expect(await session.tap(() => Promise.reject(new Error()))).toBe('unavailable')
  session.play('model')
  expect(audio.play).toHaveBeenCalledWith('model')
  expect(await session.tap(() => Promise.resolve([]))).toBe('unavailable')
  const track = { stop: jest.fn() }
  expect(await session.tap(() => Promise.resolve([track]))).toEqual(expect.any(Function))
  session.discard()
  expect(track.stop).toHaveBeenCalledTimes(1)
})

it('can abandon an unanswered request and release a late grant without disturbing the retry', async () => {
  const { audio, session } = setup()
  const first = Promise.withResolvers<Track[]>()
  const retry = Promise.withResolvers<Track[]>()
  const old = session.tap(() => first.promise)
  expect(audio.unlock).toHaveBeenCalledTimes(1)
  session.discard()
  const current = session.tap(() => retry.promise)
  const late = [{ stop: jest.fn() }, { stop: jest.fn() }]
  first.resolve(late)
  expect(await old).toBe('cancelled')
  for (const track of late) expect(track.stop).toHaveBeenCalledTimes(1)
  session.play('model')
  expect(audio.play).not.toHaveBeenCalled()
  expect(await session.tap(() => Promise.resolve([]))).toBe('busy')
  const active = { stop: jest.fn() }
  retry.resolve([active])
  expect(await current).toEqual(expect.any(Function))
  session.discard()
  session.discard()
  expect(active.stop).toHaveBeenCalledTimes(1)
})

it('stops the model before requesting, blocks playback through capture and discards local replay on exit', async () => {
  const { session, audio } = setup()
  session.play('model')
  audio.silence.mockClear()
  const track = { stop: jest.fn() }
  const request = jest.fn().mockResolvedValue([track])
  const started = session.tap(request)
  expect(audio.silence.mock.invocationCallOrder[0]).toBeLessThan(request.mock.invocationCallOrder[0]!)
  const finish = await started
  if (typeof finish !== 'function') throw new Error('Expected capture')
  session.play('model')
  session.play('replay')
  expect(audio.play).toHaveBeenCalledTimes(1)
  const samples = Uint8Array.of(1, 2, 3)
  finish(samples)
  expect(track.stop).toHaveBeenCalledTimes(1)
  session.play('replay')
  expect(audio.play).toHaveBeenLastCalledWith(samples)
  session.discard()
  expect(samples).toEqual(new Uint8Array(3))
  session.play('replay')
  expect(audio.play).toHaveBeenCalledTimes(2)
})

it('drops a delayed recorder callback after cancel and retry', async () => {
  const { session, audio } = setup()
  const finish = await session.tap(() => Promise.resolve([{ stop: jest.fn() }]))
  if (typeof finish !== 'function') throw new Error('Expected capture')
  session.discard()
  const active = { stop: jest.fn() }
  await session.tap(() => Promise.resolve([active]))
  const stale = Uint8Array.of(42)
  finish(stale)
  expect(stale[0]).toBe(0)
  expect(active.stop).not.toHaveBeenCalled()
  session.discard()
  session.play('replay')
  expect(audio.play).not.toHaveBeenCalled()
})
