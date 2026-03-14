export function getLineAroundCaret(editEl) {
  const caretOffset = getCaretOffsetWithin(editEl)
  if (caretOffset == null) return null

  const full = editEl.textContent ?? ''
  const lineStart = full.lastIndexOf('\n', caretOffset - 1) + 1
  const nextNl = full.indexOf('\n', caretOffset)
  const lineEnd = nextNl === -1 ? full.length : nextNl
  const lineText = full.slice(lineStart, lineEnd)

  return {
    fullText: full,
    caretOffset,
    lineStart,
    lineEnd,
    lineText,
    caretCol: caretOffset - lineStart,
  }
}

export function replaceRange(editEl, start, end, insert, caretOffset) {
  const full = editEl.textContent ?? ''
  const updated = full.slice(0, start) + insert + full.slice(end)
  editEl.textContent = updated
  setCaretOffsetWithin(editEl, caretOffset)
}

export function setCaretOffsetWithin(container, offset) {
  const range = document.createRange()
  range.selectNodeContents(container)

  const { node, nodeOffset } = findTextNodeAtOffset(container, offset)
  range.setStart(node, nodeOffset)
  range.collapse(true)

  const sel = window.getSelection()
  sel.removeAllRanges()
  sel.addRange(range)
}

// Get the current selection range as character offsets
export function getSelectionRange(editEl) {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return null

  const range = sel.getRangeAt(0)
  if (!editEl.contains(range.startContainer)) return null

  // Get start offset
  const startRange = range.cloneRange()
  startRange.selectNodeContents(editEl)
  startRange.setEnd(range.startContainer, range.startOffset)
  const start = startRange.toString().length

  // Get end offset
  const endRange = range.cloneRange()
  endRange.selectNodeContents(editEl)
  endRange.setEnd(range.endContainer, range.endOffset)
  const end = endRange.toString().length

  const text = editEl.textContent?.slice(start, end) ?? ''

  return { start, end, text, length: end - start }
}

// Check if text is wrapped with a delimiter (e.g., "**bold**" or "*italic*")
export function isWrappedWith(text, delimiter) {
  if (!text || text.length <= delimiter.length * 2) return false
  return text.startsWith(delimiter) && text.endsWith(delimiter)
}

// Remove delimiter wrapper from text
export function unwrapText(text, delimiter) {
  if (!isWrappedWith(text, delimiter)) return text
  return text.slice(delimiter.length, text.length - delimiter.length)
}

function getCaretOffsetWithin(container) {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return null
  const range = sel.getRangeAt(0)
  if (!container.contains(range.startContainer)) return null

  const pre = document.createRange()
  pre.selectNodeContents(container)
  pre.setEnd(range.startContainer, range.startOffset)
  return pre.toString().length
}

function findTextNodeAtOffset(container, offset) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null)
  let node = walker.nextNode()
  let remaining = offset

  if (!node) {
    const t = document.createTextNode('')
    container.appendChild(t)
    return { node: t, nodeOffset: 0 }
  }

  while (node) {
    const len = node.nodeValue.length
    if (remaining <= len) return { node, nodeOffset: remaining }
    remaining -= len
    node = walker.nextNode()
  }

  // clamp
  const last = container.lastChild
  if (last && last.nodeType === Node.TEXT_NODE) {
    return { node: last, nodeOffset: last.nodeValue.length }
  }
  const t = document.createTextNode('')
  container.appendChild(t)
  return { node: t, nodeOffset: 0 }
}
  