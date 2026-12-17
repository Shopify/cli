import {LinksContext, ContextValue as LinksContextValue} from '../contexts/LinksContext.js'
import {Text} from 'ink'
import React, {FunctionComponent, useContext} from 'react'
import ansiEscapes from 'ansi-escapes'
import supportsHyperlinks from 'supports-hyperlinks'
import chalk from 'chalk'

interface LinkProps {
  url: string
  label?: string
  showUrl?: boolean
}

function link({label, url, showUrl = false}: LinkProps, linksContext: LinksContextValue | null) {
  const hyperlinks = supportsHyperlinks.stdout
  if (hyperlinks && !showUrl) {
    return ansiEscapes.link(label ?? url, url)
  }

  const shownLabel = label && hyperlinks ? ansiEscapes.link(label, url) : label
  if (linksContext === null) {
    if (url === (label ?? url)) {
      return hyperlinks ? ansiEscapes.link(url, url) : url
    }
    return shownLabel ? `${shownLabel} ${chalk.dim(`( ${url} )`)}` : url
  }

  // Inside a LinksContext, register every link in the footnote table — even
  // ones whose label equals the URL — so the visible label stays compact and
  // the URL is rendered outside the bordered box where it can wrap without
  // being interleaved with `│` characters.
  const linkId = linksContext.addLink(label, url)
  return shownLabel ? `${shownLabel} [${linkId}]` : `[${linkId}]`
}

/**
 * `Link` displays a clickable link when supported by the terminal. Where it isn't supported, or with `showUrl`, it
 * also shows the URL as text, and the label stays clickable where the terminal supports it.
 */
const Link: FunctionComponent<LinkProps> = (props): JSX.Element => {
  const linksContext = useContext(LinksContext)

  return <Text>{link(props, linksContext)}</Text>
}

export {Link}
