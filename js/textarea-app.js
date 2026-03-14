import { debounce } from './utils.js'
import { installMarkdownHelpers } from './md-helpers.js'
import { getSelectionRange, replaceRange, setCaretOffsetWithin, isWrappedWith, unwrapText } from './selection.js'

export function initEditorApp({ editorSelector, linkQrSelector, linkMdSelector }) {
  const article = document.querySelector(editorSelector)
  if (!article) throw new Error(`Editor not found: ${editorSelector}`)

  const linkQr = document.querySelector(linkQrSelector)
  const linkMd = document.querySelector(linkMdSelector)

  // --- your event wiring (unchanged logic) ---
  article.addEventListener('input', debounce(500, save))
  article.addEventListener('blur', save)

  addEventListener('DOMContentLoaded', load)
  addEventListener('hashchange', load)
  addEventListener('pageshow', (e) => {
    if (e.persisted) load()
    queueMicrotask(() => article.focus())
  })

  addEventListener('load', () => {
    new MutationObserver(save).observe(article, { attributeFilter: ['style'] })
  })

  addEventListener('keydown', e => {
    if (e.isComposing || e.defaultPrevented) return

    if ((e.metaKey || e.ctrlKey) && e.key === '?') {
      e.preventDefault()
      toggleHelp()
    } else if ((e.metaKey || e.ctrlKey) && e.key === 'r') {
      e.preventDefault()
      location.href = '/md' + location.hash
    } else if ((e.metaKey || e.ctrlKey) && e.key === 'q') {
      e.preventDefault()
      linkQr?.click()
    } else if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
      e.preventDefault()
      toggleFormat('**')
    } else if ((e.metaKey || e.ctrlKey) && e.key === 'i') {
      e.preventDefault()
      toggleFormat('*')
    } else if ((e.metaKey || e.ctrlKey) && e.key === 'e') {
      e.preventDefault()
      toggleFormat('`')
    } else if ((e.metaKey || e.ctrlKey) && e.key === 's') {
      e.preventDefault()
      downloadMd()
    }
  })

  // Markdown helper hints
  installMarkdownHelpers(article)

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js')
  }

  // Help panel
  const helpBtn = document.getElementById('help-btn')
  const helpBackdrop = document.getElementById('help-backdrop')
  const helpDialog = document.getElementById('help-dialog')

  // Ensure dialog has role and aria-labelledby (already in HTML)
  helpDialog.setAttribute('role', 'dialog')
  helpDialog.setAttribute('aria-labelledby', 'help-title')

  // Button relationship
  helpBtn?.setAttribute('aria-controls', 'help-dialog')

  let previouslyFocusedElement = null

  function openHelp() {
    previouslyFocusedElement = document.activeElement
    helpBackdrop.setAttribute('open', '')
    helpDialog.showModal()
    helpBtn.setAttribute('aria-expanded', 'true')
    // Prevent background scrolling
    document.body.style.overflow = 'hidden'
  }

  function closeHelp() {
    helpBackdrop.removeAttribute('open')
    helpDialog.close()
    helpBtn.removeAttribute('aria-expanded')
    // Restore background scrolling
    document.body.style.overflow = ''
    // Return focus to button or previously focused element
    if (previouslyFocusedElement) {
      previouslyFocusedElement.focus()
    } else {
      helpBtn.focus()
    }
  }

  function toggleHelp() {
    if (helpBackdrop.hasAttribute('open')) closeHelp()
    else openHelp()
  }

  helpBtn?.addEventListener('click', (e) => {
    e.preventDefault()
    toggleHelp()
  })

  // Close on Escape (handled via dialog's cancel event)
  helpDialog.addEventListener('cancel', closeHelp) // ESC triggers cancel


  function updateLinks() {
    const hash = location.hash || ''
    if (linkQr) linkQr.href = '/qr?from=edit' + hash
    if (linkMd) linkMd.href = '/md' + hash
  }

  addEventListener('DOMContentLoaded', updateLinks)
  addEventListener('hashchange', updateLinks)

  async function load() {
    try {
      if (location.hash !== '') await set(location.hash)
      else {
        await set(localStorage.getItem('hash') ?? '')
        if (article.textContent) history.replaceState({}, '', await get())
        article.focus()
      }
    } catch (e) {
      article.textContent = ''
      article.removeAttribute('style')
      article.focus()
    }
    updateTitle()
    updateLinks()
  }

  async function save() {
    const hash = await get()
    if (location.hash !== hash) history.replaceState({}, '', hash)
    try { localStorage.setItem('hash', hash) } catch (e) {}
    updateTitle()
    updateLinks()
  }

  async function set(hash) {
    if (!hash) return
    const [content, style] = (await decompress(hash.slice(1))).split('\x00')
    article.textContent = content
    if (style) article.setAttribute('style', style)
    else article.removeAttribute('style')
  }

  async function get() {
    const style = article.getAttribute('style')
    const content = article.textContent + (style !== null ? '\x00' + style : '')
    return '#' + await compress(content)
  }

  function updateTitle() {
    const match = article.textContent.match(/^\n*#(.+)\n/)
    document.title = match?.[1] ?? 'Textarea'
  }

  async function compress(string) {
    const byteArray = new TextEncoder().encode(string)
    const stream = new CompressionStream('deflate-raw')
    const writer = stream.writable.getWriter()
    writer.write(byteArray)
    writer.close()
    const buffer = await new Response(stream.readable).arrayBuffer()
    return new Uint8Array(buffer).toBase64({ alphabet: 'base64url' })
  }

  async function decompress(b64) {
    const byteArray = Uint8Array.fromBase64(b64, { alphabet: 'base64url' })
    const stream = new DecompressionStream('deflate-raw')
    const writer = stream.writable.getWriter()
    writer.write(byteArray)
    writer.close()
    const buffer = await new Response(stream.readable).arrayBuffer()
    return new TextDecoder().decode(buffer)
  }

  async function downloadMd() {
    updateTitle()
    const markdown = article.textContent
    const blob = new Blob([markdown], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    const title = document.title.trim() || 'textarea'
    a.download = title + '.md'
    a.click()
    URL.revokeObjectURL(url)
  }

  function toggleFormat(delimiter) {
    const range = getSelectionRange(article)
    if (!range || range.length === 0) return
    let text = range.text
    if (isWrappedWith(text, delimiter)) {
      text = unwrapText(text, delimiter)
    } else {
      text = delimiter + text + delimiter
    }
    replaceRange(article, range.start, range.end, text, range.start + text.length)
  }

}
