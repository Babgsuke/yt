const TelegramBot = require("node-telegram-bot-api");
const yts = require("yt-search");
const fs = require("fs");
const path = require("path");
const { exec } = require("child_process");

const TOKEN = "7775325638:AAGA7ESrnearmE19G3PrircEZahvRLUVa4g"; // jangan hardcode di publik
const bot = new TelegramBot(TOKEN, { polling: true });

const downloadDir = path.join(__dirname, "downloads");
if (!fs.existsSync(downloadDir)) fs.mkdirSync(downloadDir);

// simpan hasil search per chat
const searchCache = {};

// /start
bot.onText(/\/start/, msg => {
	bot.sendMessage(
		msg.chat.id,
		"🎵 *Music Downloader*\n\nKetik *judul lagu* yang ingin dicari",
		{ parse_mode: "Markdown" }
	);
});

// terima teks (judul lagu)
bot.on("message", async msg => {
	if (!msg.text || msg.text.startsWith("/")) return;

	const chatId = msg.chat.id;
	const query = msg.text;

	bot.sendMessage(chatId, "🔍 Mencari lagu...");

	try {
		const res = await yts(query + " music");
		const videos = res.videos.slice(0, 5);

		if (videos.length === 0) {
			return bot.sendMessage(chatId, "❌ Lagu tidak ditemukan");
		}

		searchCache[chatId] = videos;

		let text = "🎶 *Hasil Pencarian:*\n\n";
		videos.forEach((v, i) => {
			text += `${i + 1}. ${v.title}\n`;
			text += `   ⏱ ${v.timestamp}\n\n`;
		});

		const buttons = videos.map((_, i) => [
			{ text: `${i + 1}`, callback_data: `pick_${i}` }
		]);

		bot.sendMessage(chatId, text, {
			parse_mode: "Markdown",
			reply_markup: { inline_keyboard: buttons }
		});
	} catch (err) {
		console.error(err);
		bot.sendMessage(chatId, "❌ Terjadi kesalahan");
	}
});

// handle klik angka
bot.on("callback_query", async q => {
	const chatId = q.message.chat.id;
	const data = q.data;

	if (!data.startsWith("pick_")) return;

	const index = parseInt(data.split("_")[1]);
	const videos = searchCache[chatId];

	bot.answerCallbackQuery(q.id);

	if (!videos || !videos[index]) {
		return bot.sendMessage(
			chatId,
			"❌ Data lagu tidak ditemukan, cari ulang"
		);
	}

	const video = videos[index];
	const safeTitle = video.title.replace(/[^\w\s]/gi, "");
	const filePath = path.join(downloadDir, `${safeTitle}.mp3`);

	bot.sendMessage(chatId, `⬇️ Download: *${video.title}*`, {
		parse_mode: "Markdown"
	});

	// yt-dlp command
	const cmd = `
yt-dlp \
--cookies cookies.txt \
--js-runtimes node \
--remote-components ejs:github \
-f bestaudio/best \
--extract-audio \
--audio-format mp3 \
--audio-quality 0 \
--no-playlist \
-o "${filePath}" \
"${video.url}"
`;

	exec(cmd, async err => {
		if (err) {
			console.error(err);
			return bot.sendMessage(chatId, "❌ Gagal download lagu");
		}

		await bot.sendAudio(chatId, filePath, {
			title: video.title
		});

		fs.unlinkSync(filePath);
	});
});
