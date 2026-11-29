const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '16kb' }));

const platforms = [
    { name: 'Instagram', domains: ['instagram.com'] },
    { name: 'TikTok', domains: ['tiktok.com'] },
    { name: 'YouTube', domains: ['youtube.com', 'youtu.be'] }
];

function detectPlatform(url) {
    const host = url.hostname.toLowerCase();

    return platforms.find(item =>
        item.domains.some(domain =>
            host === domain || host.endsWith('.' + domain)
        )
    );
}

app.get('/', (req, res) => {
    res.json({
        app: 'SAQLARO',
        status: 'online',
        version: '1.1.0',
        platforms: ['Instagram', 'TikTok', 'YouTube']
    });
});

app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'SAQLARO server ishlayapti!'
    });
});

app.post('/api/check', (req, res) => {
    const { url } = req.body || {};

    if (!url || typeof url !== 'string') {
        return res.status(400).json({
            success: false,
            message: 'Havola kiritilmadi.'
        });
    }

    let parsed;

    try {
        parsed = new URL(url);
    } catch {
        return res.status(400).json({
            success: false,
            message: 'Havola noto‘g‘ri.'
        });
    }

    if (parsed.protocol !== 'https:') {
        return res.status(400).json({
            success: false,
            message: 'Faqat HTTPS havolalar qabul qilinadi.'
        });
    }

    const platform = detectPlatform(parsed);

    if (!platform) {
        return res.status(400).json({
            success: false,
            accepted: false,
            message: 'Bu platforma hozircha qo‘llab-quvvatlanmaydi.'
        });
    }

    return res.json({
        success: true,
        accepted: true,
        platform: platform.name,
        previewAvailable: false,
        downloadAvailable: false,
        formats: [],
        message: 'Havola tekshirildi. Media ma’lumotlarini olish va yuklash xizmati hali ulanmagan.'
    });
});


// YouTube rasmiy oEmbed preview
app.post('/api/preview', async (req, res) => {
    const { url } = req.body || {};

    if (!url || typeof url !== 'string') {
        return res.status(400).json({
            success: false,
            message: 'Havola kiritilmadi.'
        });
    }

    try {
        const parsed = new URL(url);

        if (parsed.protocol !== 'https:') {
            return res.status(400).json({
                success: false,
                message: 'Faqat HTTPS havolalar qabul qilinadi.'
            });
        }

        const host = parsed.hostname.toLowerCase();
        const isYouTube = [
            'youtube.com',
            'www.youtube.com',
            'm.youtube.com',
            'youtu.be',
            'www.youtu.be'
        ].includes(host);

        if (!isYouTube) {
            return res.status(400).json({
                success: false,
                previewAvailable: false,
                message: 'Hozircha faqat YouTube preview ishlaydi.'
            });
        }

        let videoId = '';

        if (host.endsWith('youtu.be')) {
            videoId = parsed.pathname.split('/').filter(Boolean)[0] || '';
        } else if (parsed.pathname === '/watch') {
            videoId = parsed.searchParams.get('v') || '';
        } else {
            const match = parsed.pathname.match(
                /^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})(?:\/|$)/
            );
            videoId = match ? match[1] : '';
        }

        if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
            return res.status(400).json({
                success: false,
                message: 'YouTube video havolasi noto‘g‘ri.'
            });
        }

        const videoUrl =
            `https://www.youtube.com/watch?v=${videoId}`;

        const apiUrl = new URL('https://www.youtube.com/oembed');
        apiUrl.searchParams.set('url', videoUrl);
        apiUrl.searchParams.set('format', 'json');

        const response = await fetch(apiUrl, {
            signal: AbortSignal.timeout(8000)
        });

        if (!response.ok) {
            return res.status(502).json({
                success: false,
                previewAvailable: false,
                message: 'YouTube preview ma’lumotlarini bermadi.'
            });
        }

        const data = await response.json();

        const titleMatch = typeof data.html === 'string'
            ? data.html.match(/<iframe\b[^>]*\btitle="([^"]*)"/i)
            : null;

        const title = titleMatch
            ? titleMatch[1]
            : null;

        return res.json({
            success: true,
            platform: 'YouTube',
            previewAvailable: true,
            media: {
                title: title,
                author: data.author_name || null,
                thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
                videoId: videoId,
                embedUrl: `https://www.youtube.com/embed/${videoId}`
            }
        });

    } catch (error) {
        console.error('Preview xatosi:', error.message);

        return res.status(502).json({
            success: false,
            previewAvailable: false,
            message: 'Preview ma’lumotlarini olishda xatolik yuz berdi.'
        });
    }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`SAQLARO server ${PORT} portda ishlayapti`);
});
