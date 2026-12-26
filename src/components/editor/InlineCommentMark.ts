import { Mark, mergeAttributes } from '@tiptap/core'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    inlineComment: {
      setInlineComment: (commentId: string) => ReturnType
      unsetInlineComment: () => ReturnType
    }
  }
}

export const InlineCommentMark = Mark.create({
  name: 'inlineComment',
  inclusive: false,
  excludes: '',

  addAttributes() {
    return {
      commentId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-comment-id'),
        renderHTML: (attributes) => {
          if (!attributes.commentId) return {}
          return {
            'data-comment-id': attributes.commentId
          }
        }
      }
    }
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-comment-id]'
      }
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        class:
          'sn-inline-comment bg-amber-400/20 dark:bg-amber-400/20 border-b-2 border-amber-500/70 rounded-[2px] cursor-pointer transition-colors hover:bg-amber-400/35'
      }),
      0
    ]
  },

  addCommands() {
    return {
      setInlineComment:
        (commentId: string) =>
        ({ commands }) =>
          commands.setMark(this.name, { commentId }),
      unsetInlineComment:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name)
    }
  }
})
