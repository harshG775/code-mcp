import { defineRelations } from "drizzle-orm";

import * as schema from "#/packages/db/schema";

export const relations = defineRelations(schema, (r) => ({
    user: {
        workspaces: r.many.workspace(),
        sessions: r.many.session(),
        accounts: r.many.account(),
        oauthClients: r.many.oauthClient(),
        oauthRefreshTokens: r.many.oauthRefreshToken(),
        oauthAccessTokens: r.many.oauthAccessToken(),
        oauthConsents: r.many.oauthConsent(),
    },

    session: {
        user: r.one.user({
            from: r.session.userId,
            to: r.user.id,
            optional: false,
        }),
        oauthRefreshTokens: r.many.oauthRefreshToken(),
        oauthAccessTokens: r.many.oauthAccessToken(),
    },

    account: {
        user: r.one.user({
            from: r.account.userId,
            to: r.user.id,
            optional: false,
        }),
    },

    oauthClient: {
        user: r.one.user({
            from: r.oauthClient.userId,
            to: r.user.id,
        }),
        clientResources: r.many.oauthClientResource(),
        refreshTokens: r.many.oauthRefreshToken(),
        accessTokens: r.many.oauthAccessToken(),
        consents: r.many.oauthConsent(),
    },

    oauthResource: {
        clientResources: r.many.oauthClientResource(),
    },

    oauthClientResource: {
        client: r.one.oauthClient({
            from: r.oauthClientResource.clientId,
            to: r.oauthClient.clientId,
            optional: false,
        }),
        resource: r.one.oauthResource({
            from: r.oauthClientResource.resourceId,
            to: r.oauthResource.identifier,
            optional: false,
        }),
    },

    oauthRefreshToken: {
        client: r.one.oauthClient({
            from: r.oauthRefreshToken.clientId,
            to: r.oauthClient.clientId,
            optional: false,
        }),
        session: r.one.session({
            from: r.oauthRefreshToken.sessionId,
            to: r.session.id,
        }),
        user: r.one.user({
            from: r.oauthRefreshToken.userId,
            to: r.user.id,
            optional: false,
        }),
        accessTokens: r.many.oauthAccessToken(),
    },

    oauthAccessToken: {
        client: r.one.oauthClient({
            from: r.oauthAccessToken.clientId,
            to: r.oauthClient.clientId,
            optional: false,
        }),
        session: r.one.session({
            from: r.oauthAccessToken.sessionId,
            to: r.session.id,
        }),
        user: r.one.user({
            from: r.oauthAccessToken.userId,
            to: r.user.id,
        }),
        refreshToken: r.one.oauthRefreshToken({
            from: r.oauthAccessToken.refreshId,
            to: r.oauthRefreshToken.id,
        }),
    },

    oauthConsent: {
        client: r.one.oauthClient({
            from: r.oauthConsent.clientId,
            to: r.oauthClient.clientId,
            optional: false,
        }),
        user: r.one.user({
            from: r.oauthConsent.userId,
            to: r.user.id,
        }),
    },

    workspace: {
        user: r.one.user({
            from: r.workspace.userId,
            to: r.user.id,
            optional: false,
        }),
    },

    activeWorkspace: {
        user: r.one.user({
            from: r.activeWorkspace.userId,
            to: r.user.id,
            optional: false,
        }),
        workspace: r.one.workspace({
            from: r.activeWorkspace.workspaceId,
            to: r.workspace.id,
            optional: false,
        }),
    },
}));
