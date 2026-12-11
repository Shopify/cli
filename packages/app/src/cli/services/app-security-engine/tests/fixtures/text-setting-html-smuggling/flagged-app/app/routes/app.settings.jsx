import {Form, useLoaderData} from 'react-router'
import {authenticate} from '../shopify.server'

const SETTINGS_QUERY = `#graphql
  query StorefrontWidgetSettings {
    currentAppInstallation {
      id
      customJs: metafield(namespace: "settings", key: "custom_js") {
        value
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

export async function loader({request}) {
  const {admin} = await authenticate.admin(request)
  const response = await admin.graphql(SETTINGS_QUERY)
  const {data} = await response.json()
  return {customJs: data.currentAppInstallation.customJs?.value ?? ''}
}

export async function action({request}) {
  const {admin} = await authenticate.admin(request)
  const formData = await request.formData()
  const settings = await (await admin.graphql(SETTINGS_QUERY)).json()

  await admin.graphql(SAVE_SETTINGS, {
    variables: {
      metafields: [
        {
          ownerId: settings.data.currentAppInstallation.id,
          namespace: 'settings',
          key: 'custom_js',
          type: 'multi_line_text_field',
          value: String(formData.get('customJs') ?? ''),
        },
      ],
    },
  })
  return {saved: true}
}

export default function StorefrontWidgetSettings() {
  const {customJs} = useLoaderData()

  return (
    <Form method="post">
      <label htmlFor="customJs">Custom JavaScript</label>
      <textarea id="customJs" name="customJs" rows={12} defaultValue={customJs} />
      <button type="submit">Save</button>
    </Form>
  )
}
