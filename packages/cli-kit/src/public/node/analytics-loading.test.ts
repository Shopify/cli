import {sendAnalyticsEventFromStdin} from './analytics.js'
import {publishMonorailEvent} from './monorail.js'
import {readStdinString} from './system.js'
import {describe, expect, test, vi} from 'vitest'

const eventCollectorModule = vi.hoisted(() => ({loads: 0, publishEventCollectorEvent: vi.fn()}))

vi.mock('./monorail.js')
vi.mock('./system.js')
vi.mock('../../private/node/otel-metrics.js')
vi.mock('../../private/node/analytics/event-collector/index.js', () => {
  eventCollectorModule.loads += 1
  return {publishEventCollectorEvent: eventCollectorModule.publishEventCollectorEvent}
})

describe('sendAnalyticsEventFromStdin', () => {
  test('loads the event collector code only when it sends the event to the event collector', async () => {
    // Given
    vi.mocked(publishMonorailEvent).mockResolvedValue({type: 'ok'})
    eventCollectorModule.publishEventCollectorEvent.mockResolvedValue({type: 'ok'})
    const payload = {public: {command: 'app info', cmd_all_exit: 'ok'}, sensitive: {}}
    const destinations = {skipMonorailAnalytics: false, skipMetricAnalytics: true}

    // When
    vi.mocked(readStdinString).mockResolvedValueOnce(
      JSON.stringify({payload, ...destinations, skipEventCollectorAnalytics: true}),
    )
    await sendAnalyticsEventFromStdin()

    // Then
    expect(publishMonorailEvent).toHaveBeenCalledOnce()
    expect(eventCollectorModule.loads).toBe(0)

    // When
    vi.mocked(readStdinString).mockResolvedValueOnce(
      JSON.stringify({payload, ...destinations, skipEventCollectorAnalytics: false}),
    )
    await sendAnalyticsEventFromStdin()

    // Then
    expect(eventCollectorModule.loads).toBe(1)
    expect(eventCollectorModule.publishEventCollectorEvent).toHaveBeenCalledOnce()
  })
})
