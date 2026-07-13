/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const messageTypeOpen = 'open-url-in-container.open'
const maxConcurrentOpeners = 4
const defaultCookieStoreId = 'firefox-default'

let browserInfo = null
let activeOpeners = 0
const pendingOpeners = []
const containerLocks = new Map()

browser.runtime.onMessage.addListener((message) => {
	if (!message || message.type !== messageTypeOpen) {
		return
	}

	return enqueueOpen(message.params, message.openerTab)
})

function enqueueOpen(params, openerTab) {
	return new Promise((resolve, reject) => {
		pendingOpeners.push({ params, openerTab, resolve, reject })
		drainOpeners()
	})
}

function drainOpeners() {
	while (activeOpeners < maxConcurrentOpeners && pendingOpeners.length > 0) {
		const job = pendingOpeners.shift()
		activeOpeners++

		openUrl(job.params, job.openerTab)
			.then(job.resolve)
			.catch(job.reject)
			.finally(() => {
				activeOpeners--
				drainOpeners()
			})
	}
}

async function openUrl(params, openerTab) {
	const container = await getOrCreateContainer(params)
	return await newTab(container, params, openerTab)
}

async function getOrCreateContainer(params) {
	if (params.name === 'default') {
		return null
	}

	const lockKey = params.id ? `id:${params.id}` : `name:${params.name}`
	return await withContainerLock(lockKey, async () => {
		const container = await getContainer(params)
		if (container) {
			return container
		}

		return await createContainer(params)
	})
}

async function withContainerLock(key, callback) {
	const previousLock = containerLocks.get(key) || Promise.resolve()
	let releaseCurrentLock
	const currentLock = new Promise((resolve) => {
		releaseCurrentLock = resolve
	})

	const queuedLock = previousLock.then(() => currentLock)
	containerLocks.set(key, queuedLock)

	try {
		await previousLock
		return await callback()
	} finally {
		releaseCurrentLock()
		if (containerLocks.get(key) === queuedLock) {
			containerLocks.delete(key)
		}
	}
}

async function getContainer(params) {
	if (params.id) {
		return await browser.contextualIdentities.get(params.id)
	}

	const containers = await browser.contextualIdentities.query({
		name: params.name,
	})
	return containers[0]
}

async function createContainer(params) {
	return await browser.contextualIdentities.create({
		name: params.name,
		color: params.color,
		icon: params.icon,
	})
}

async function newTab(container, params, openerTab) {
	if (!browserInfo) {
		browserInfo = await browser.runtime.getBrowserInfo()
	}

	let cookieStoreId = defaultCookieStoreId
	if (container !== null) {
		cookieStoreId = container.cookieStoreId
	}

	const createTabParams = {
		cookieStoreId: cookieStoreId,
		url: params.url,
		index: params.index !== undefined ? params.index : openerTab.index,
		pinned: params.pinned,
	}

	if (parseInt(browserInfo.version, 10) >= 58) {
		createTabParams.openInReaderMode = params.openInReaderMode
	} else {
		console.warn('openInReaderMode parameter is not supported in Firefox < 58')
	}

	return await browser.tabs.create(createTabParams)
}
