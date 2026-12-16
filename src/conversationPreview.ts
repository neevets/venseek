import type { Chat } from './App.tsx'

export const conversationPreview: Chat = {
  id: 'preview-volume',
  title: 'Conversation preview · Volume slider',
  messages: [
    {
      role: 'user',
      content: 'My volume slider jumps back to 50 when I reload after muting it. I restore the volume with savedVolume || 50. Why does it lose the zero?',
    },
    {
      role: 'assistant',
      provider: 'deepseek',
      content: 'In JavaScript, `0` is falsy, so `|| 50` replaces a saved zero with 50. Use `??` to apply the default only when the saved value is `null` or `undefined`.\n\n```js\nconst volume = savedVolume ?? 50;\n```',
    },
    {
      role: 'user',
      content: 'Venice, how would you test that fix?',
    },
    {
      role: 'assistant',
      provider: 'venice',
      content: "I’d check three cases:\n\n- **Muted:** save `0` and reload. The slider should stay at zero.\n- **Custom volume:** save `25` and reload. It should come back at 25.\n- **First visit:** clear the saved value and reload. The slider should start at 50.",
    },
  ],
}
