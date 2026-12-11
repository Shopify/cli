import {Form, useActionData, useLoaderData} from 'react-router'
import {authenticate} from '../shopify.server'

const FONTS = ['system', 'serif', 'monospace']
const LAYOUTS = ['inline', 'floating']
const HEX_COLOR = /^#[0-9a-f]{6}$/i
const MAX_HEADLINE_LENGTH = 80
const DEFAULT_WIDGET = {accent_color: '#008060', font: 'system', layout: 'inline', headline: ''}

const SETTINGS_QUERY = `#graphql
  query StorefrontWidgetSettings {
    currentAppInstallation {
      id
      widget: metafield(namespace: "settings", key: "widget") {
        jsonValue
      }
    }
  }`

const SAVE_SETTINGS = `#graphql
  mutation SaveStorefrontWidgetSettings($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      userErrors {
        field
        message
      }
    }
  }`

function parseWidgetSettings(formData) {
  const widget = {
    accent_color: String(formData.get('accentColor') ?? ''),
    font: String(formData.get('font') ?? ''),
    layout: String(formData.get('layout') ?? ''),
    headline: String(formData.get('headline') ?? ''),
  }
  const valid =
    HEX_COLOR.test(widget.accent_color) &&
    FONTS.includes(widget.font) &&
    LAYOUTS.includes(widget.layout) &&
    widget.headline.length <= MAX_HEADLINE_LENGTH
  return valid ? widget : undefined
}

export async function loader({request}) {
  const {admin} = await authenticate.admin(request)
  const response = await admin.graphql(SETTINGS_QUERY)
  const {data} = await response.json()
  return {widget: data.currentAppInstallation.widget?.jsonValue ?? DEFAULT_WIDGET}
}

export async function action({request}) {
  const {admin} = await authenticate.admin(request)
  const widget = parseWidgetSettings(await request.formData())
  if (!widget) return Response.json({error: 'Choose a color, a font and a layout from the list.'}, {status: 400})

  const settings = await (await admin.graphql(SETTINGS_QUERY)).json()
  await admin.graphql(SAVE_SETTINGS, {
    variables: {
      metafields: [
        {
          ownerId: settings.data.currentAppInstallation.id,
          namespace: 'settings',
          key: 'widget',
          type: 'json',
          value: JSON.stringify(widget),
        },
      ],
    },
  })
  return {saved: true}
}

export default function StorefrontWidgetSettings() {
  const {widget} = useLoaderData()
  const result = useActionData()

  return (
    <Form method="post">
      {result?.error ? <p role="alert">{result.error}</p> : null}
      <label htmlFor="accentColor">Accent color</label>
      <input id="accentColor" name="accentColor" type="color" defaultValue={widget.accent_color} />
      <label htmlFor="font">Font</label>
      <select id="font" name="font" defaultValue={widget.font}>
        {FONTS.map((font) => (
          <option key={font} value={font}>
            {font}
          </option>
        ))}
      </select>
      <label htmlFor="layout">Layout</label>
      <select id="layout" name="layout" defaultValue={widget.layout}>
        {LAYOUTS.map((layout) => (
          <option key={layout} value={layout}>
            {layout}
          </option>
        ))}
      </select>
      <label htmlFor="headline">Headline</label>
      <input id="headline" name="headline" maxLength={MAX_HEADLINE_LENGTH} defaultValue={widget.headline} />
      <button type="submit">Save</button>
    </Form>
  )
}
