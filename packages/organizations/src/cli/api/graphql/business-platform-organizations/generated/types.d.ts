/* eslint-disable @typescript-eslint/consistent-type-definitions, @typescript-eslint/naming-convention, @typescript-eslint/no-explicit-any, tsdoc/syntax, @typescript-eslint/no-duplicate-type-constituents, @typescript-eslint/no-redundant-type-constituents, @nx/enforce-module-boundaries  */
import {JsonMapType} from '@shopify/cli-kit/node/toml'
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type MakeOptional<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]?: Maybe<T[SubKey]> };
export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]: Maybe<T[SubKey]> };
export type MakeEmpty<T extends { [key: string]: unknown }, K extends keyof T> = { [_ in K]?: never };
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  AccessRoleAssignee: { input: any; output: any; }
  /** The ID for an AccessRole. */
  AccessRoleID: { input: any; output: any; }
  AccessRoleRecordId: { input: any; output: any; }
  /** The ID for a ActionAudit. */
  ActionAuditID: { input: any; output: any; }
  /** The ID for a Address. */
  AddressID: { input: any; output: any; }
  /** The ID for a Attestation. */
  AttestationID: { input: any; output: any; }
  /** The ID for a BulkDataOperation. */
  BulkDataOperationID: { input: any; output: any; }
  /** The ID for a BusinessUser. */
  BusinessUserID: { input: any; output: any; }
  /** The ID for a BusinessUsersImport. */
  BusinessUsersImportID: { input: any; output: any; }
  /** The ID for a CoMarketingAttachment. */
  CoMarketingAttachmentID: { input: any; output: any; }
  /** The ID for a CoMarketingBudgetLine. */
  CoMarketingBudgetLineID: { input: any; output: any; }
  /** A decimal number serialized as a string. Unlike Decimal, a null variable passes through as null. */
  CoMarketingNullableDecimal: { input: any; output: any; }
  /** The ID for a CollaboratorRelationship. */
  CollaboratorRelationshipID: { input: any; output: any; }
  /** A signed decimal number, which supports arbitrary precision and is serialized as a string. */
  Decimal: { input: any; output: any; }
  /** The ID for a DocumentAttachment. */
  DocumentAttachmentID: { input: any; output: any; }
  /** The ID for a EntitySupportingDocument. */
  EntitySupportingDocumentID: { input: any; output: any; }
  GlobalID: { input: string; output: string; }
  /** The ID for a GovernmentIdentifier. */
  GovernmentIdentifierID: { input: any; output: any; }
  /** The ID for a Group. */
  GroupID: { input: any; output: any; }
  /** An ISO 8601-encoded date */
  ISO8601Date: { input: any; output: any; }
  /** An ISO 8601-encoded datetime */
  ISO8601DateTime: { input: any; output: any; }
  /** Represents untyped JSON */
  JSON: { input: JsonMapType | string; output: JsonMapType; }
  /** The ID for a LegalEntity. */
  LegalEntityID: { input: any; output: any; }
  /**
   * An ISO 8601 date and time serialized with microsecond precision, so a value read
   * from a field can be supplied back as an argument and still compare equal to the stored row.
   */
  MicrosecondDateTime: { input: any; output: any; }
  /** The ID for a OrganizationDomain. */
  OrganizationDomainID: { input: any; output: any; }
  /** The ID for a Organization. */
  OrganizationID: { input: any; output: any; }
  /** The ID for a OrganizationUser. */
  OrganizationUserID: { input: any; output: any; }
  /** The ID for a PersonAlias. */
  PersonAliasID: { input: any; output: any; }
  /** The ID for a Person. */
  PersonID: { input: any; output: any; }
  /** The ID for a Principal. */
  PrincipalID: { input: any; output: any; }
  PropertyId: { input: string; output: string; }
  PropertyPublicID: { input: string; output: string; }
  /** The ID for a Role. */
  RoleID: { input: any; output: any; }
  /** The ID for a Shop. */
  ShopID: { input: any; output: any; }
  /** The ID for a ShopTransferRequest. */
  ShopTransferRequestID: { input: any; output: any; }
  /** The Shopify global ID of a Core app, such as `gid://shopify/App/123`. */
  ShopifyAppID: { input: any; output: any; }
  /** The ID for a ShopifyShop. */
  ShopifyShopID: { input: any; output: any; }
  /** The ID for a StoreAdditionRequest. */
  StoreAdditionRequestID: { input: any; output: any; }
  SupportedEntityId: { input: any; output: any; }
  /** The ID for a SupportingDocument. */
  SupportingDocumentID: { input: any; output: any; }
  /** An RFC 3986 and RFC 3987 compliant URI string. */
  URL: { input: string; output: string; }
};

export type StoreCreationStatus =
  | 'AWAITING_CORE_STORE_READY'
  | 'CALLING_CORE'
  | 'COMPLETE'
  | 'FAILED'
  | 'FINALIZING'
  | 'TIMED_OUT'
  | 'USER_ERROR';
