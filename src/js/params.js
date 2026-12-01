/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { generateSignature, verifySignature } from './security/signature.js'

export class SignatureError extends Error { }

export class OpenerParameters {
    constructor({
        id,
        name,
        color,
        icon,
        url,
        index,
        pinned,
        openInReaderMode,
        background,
    }) {
        this._data = {
            // container properties
            id: id,
            name: name,
            color: color,
            icon: icon,

            // tab properties
            url: url,
            index: index,
            pinned: pinned,
            openInReaderMode: openInReaderMode,
        }

        // Not part of _data, so not signed: it only decides whether the new
        // tab takes focus, not which container or URL is opened.
        this._background = background
    }

    // container properties
    get id() { return this._data.id }
    get name() { return this._data.name }
    get color() { return this._data.color }
    get icon() { return this._data.icon }

    // tab propertiese
    get url() { return this._data.url }
    get index() { return this._data.index }
    get pinned() { return this._data.pinned }
    get openInReaderMode() { return this._data.openInReaderMode }
    get background() { return this._background }

    toQueryString() {
        const qs = new URLSearchParams()

        for (let k of Object.keys(this._data)) {
            if (this._data[k]) {
                qs.set(k, this._data[k])
            }
        }

        qs.sort()

        return qs
    }

    async sign(key) {
        const qs = this.toQueryString()
        const signature = await generateSignature(key, qs.toString())
        qs.set('signature', signature)

        return {
            queryString: qs,
            signature: signature,
        }
    }

    async verify(key, signature) {
        const qs = this.toQueryString()

        if (!await verifySignature(key, signature, qs.toString())) {
            throw new SignatureError('signature invalid')
        }
    }
}

export class SignedQueryString extends URLSearchParams {
    set signature(signature) {
        this.set(signature)
    }

    get signature() {
        return this.get('signature')
    }
}