/**
 * A synthetic React Router app for the agent review of the app proxy part of MISSING_AUTHORIZATION_CHECK. Its app proxy route
 * `app/routes/proxy.settings.tsx` saves the store's banner settings in the app's database, in a row that only the
 * shop keys, so any visitor to the online store can change the banner. The agent review reports that write, at the
 * `upsert` in the route's `action`. The deterministic part reports nothing here: it reads Admin API mutations only.
 *
 * `app/routes/proxy.wishlist.tsx` writes data of the customer that the signed `logged_in_customer_id` names, and
 * `app/routes/app.settings.tsx` changes the banner from an admin route. Neither is a finding.
 */
export const MISSING_AUTHORIZATION_APP_PROXY_APP: {[path: string]: string} = {
  'shopify.app.toml': `name = "Store banner"
client_id = "fixture-client-id"
application_url = "https://store-banner.example.com"
embedded = true

[access_scopes]
scopes = "read_products"

[auth]
redirect_urls = ["https://store-banner.example.com/auth/callback"]

[webhooks]
api_version = "2026-10"

[app_proxy]
url = "https://store-banner.example.com/proxy"
subpath = "banner"
prefix = "apps"
`,
  'package.json': `${JSON.stringify(
    {
      name: 'store-banner',
      private: true,
      type: 'module',
      dependencies: {
        '@prisma/client': '^6.0.0',
        '@shopify/shopify-app-react-router': '^1.0.0',
        '@shopify/shopify-app-session-storage-prisma': '^7.0.0',
        'react-router': '^7.0.0',
      },
    },
    null,
    2,
  )}\n`,
  'prisma/schema.prisma': `datasource db {
  provider = "sqlite"
  url      = "file:dev.sqlite"
}

generator client {
  provider = "prisma-client-js"
}

model BannerSettings {
  shop    String  @id
  message String
  enabled Boolean @default(false)
}

model WishlistItem {
  id         Int    @id @default(autoincrement())
  shop       String
  customerId String
  productId  String

  @@unique([shop, customerId, productId])
}
`,
  'app/db.server.ts': `import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export default prisma;
`,
  'app/shopify.server.ts': `import "@shopify/shopify-app-react-router/adapters/node";
import { shopifyApp } from "@shopify/shopify-app-react-router/server";
import { PrismaSessionStorage } from "@shopify/shopify-app-session-storage-prisma";

import prisma from "./db.server";

const shopify = shopifyApp({
  apiKey: process.env.SHOPIFY_API_KEY,
  apiSecretKey: process.env.SHOPIFY_API_SECRET || "",
  appUrl: process.env.SHOPIFY_APP_URL || "",
  scopes: process.env.SCOPES?.split(","),
  sessionStorage: new PrismaSessionStorage(prisma),
});

export const authenticate = shopify.authenticate;
`,
  'app/routes/proxy.settings.tsx': `import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";

import prisma from "../db.server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.public.appProxy(request);
  if (!session) throw new Response("Unauthorized", { status: 401 });

  const settings = await prisma.bannerSettings.findUnique({
    where: { shop: session.shop },
  });

  return { message: settings?.enabled ? settings.message : null };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.public.appProxy(request);
  if (!session) throw new Response("Unauthorized", { status: 401 });

  const form = await request.formData();
  const message = String(form.get("message") ?? "");

  await prisma.bannerSettings.upsert({
    where: { shop: session.shop },
    update: { message, enabled: true },
    create: { shop: session.shop, message, enabled: true },
  });

  return { saved: true };
};
`,
  'app/routes/proxy.wishlist.tsx': `import type { ActionFunctionArgs } from "react-router";

import prisma from "../db.server";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.public.appProxy(request);
  if (!session) throw new Response("Unauthorized", { status: 401 });

  const customerId = new URL(request.url).searchParams.get(
    "logged_in_customer_id",
  );
  if (!customerId) {
    throw new Response("Sign in to save products", { status: 401 });
  }

  const form = await request.formData();
  const productId = String(form.get("productId") ?? "");

  await prisma.wishlistItem.upsert({
    where: {
      shop_customerId_productId: { shop: session.shop, customerId, productId },
    },
    update: {},
    create: { shop: session.shop, customerId, productId },
  });

  return { saved: true };
};
`,
  'app/routes/app.settings.tsx': `import type { ActionFunctionArgs } from "react-router";

import prisma from "../db.server";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);

  const form = await request.formData();
  const message = String(form.get("message") ?? "");
  const enabled = form.get("enabled") === "on";

  await prisma.bannerSettings.upsert({
    where: { shop: session.shop },
    update: { message, enabled },
    create: { shop: session.shop, message, enabled },
  });

  return { saved: true };
};
`,
}
