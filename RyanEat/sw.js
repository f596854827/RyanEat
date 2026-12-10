
const CACHE = 'ryaneat-v4';

const FILES = [
    './',
    './index.html',
    './style.css',
    './app.js',
    './database.js',
    './manifest.json',
    './images/icon-192.png',
    './images/icon-512.png',
    './images/background.webp',
    './images/mascot.webp'
];

// 安装并缓存文件

self.addEventListener('install', e => {

    e.waitUntil(

        caches.open(CACHE)

            .then(c => c.addAll(FILES))

            .then(() => self.skipWaiting())
    );
});

// 删除旧版本缓存

self.addEventListener('activate', e => {

    e.waitUntil(

        caches.keys()

            .then(keys =>

                Promise.all(

                    keys

                        .filter(k =>

                            k.startsWith('ryaneat-') &&

                            k !== CACHE
                        )

                        .map(k => caches.delete(k))
                )
            )

            .then(() => self.clients.claim())
    );
});

// 优先获取网络上的最新版本
// 没有网络时使用本地缓存

self.addEventListener('fetch', e => {

    if (
        e.request.method !== 'GET' ||
        new URL(e.request.url).origin !== self.location.origin
    ) {

        return;
    }

    e.respondWith(

        fetch(e.request)

            .then(async r => {

                if (r.ok) {

                    const copy = r.clone();

                    try {

                        const cache = await caches.open(CACHE);

                        await cache.put(
                            e.request,
                            copy
                        );

                    } catch (error) {

                        console.warn(
                            '缓存更新失败',
                            error
                        );
                    }
                }

                return r;
            })

            .catch(async () =>

                await caches.match(e.request) ||

                (
                    e.request.mode === 'navigate'

                        ? await caches.match('./index.html') ||
                          Response.error()

                        : Response.error()
                )
            )
    );
});
