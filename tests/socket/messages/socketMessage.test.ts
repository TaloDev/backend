import { sendMessages, sendSerializedMessages } from '../../../src/socket/messages/socketMessage.js'
import createSocketIdentifyMessage from '../../utils/createSocketIdentifyMessage.js'
import createTestSocket from '../../utils/createTestSocket.js'

describe('socketMessage', () => {
  it('should produce the same message from sendSerializedMessages as sendMessages', async () => {
    const { ticket } = await createSocketIdentifyMessage([])

    await createTestSocket(`/?ticket=${ticket}`, async (_client, wss) => {
      const conn = wss.findConnections(() => true)[0]
      const send = vi.spyOn(conn.getSocket(), 'send')

      const data = {
        channel: { id: 1, name: 'world chat', props: [{ key: 'a', value: 'b' }] },
        message: 'hello "world"\nline two',
        playerAlias: { id: 2, identifier: 'player', player: { id: 'p1', props: [] } },
      }

      sendMessages([conn], 'v1.channels.message', data)
      sendSerializedMessages([conn], 'v1.channels.message', {
        channel: JSON.stringify(data.channel),
        message: JSON.stringify(data.message),
        playerAlias: JSON.stringify(data.playerAlias),
      })

      expect(send).toHaveBeenCalledTimes(2)
      expect(send.mock.calls[1][0]).toBe(send.mock.calls[0][0])
    })
  })
})
