const { SlashCommandBuilder, AttachmentBuilder, ChatInputCommandInteraction, EmbedBuilder } = require('discord.js');
const { createCanvas, loadImage } = require("canvas");

let VERSION = '';
let allItems = null;

async function loadChampionImage(champion) {
    const url = `https://ddragon.leagueoflegends.com/cdn/${VERSION}/img/champion/${champion}.png`;
    try {
        const img = await loadImage(url);
        return img;
    } catch (e) {
        throw new Error(`Failed to load image for champion: ${champion} (${url})`);
    }
}

async function loadIconImage(id) {
    const url = `https://ddragon.leagueoflegends.com/cdn/${VERSION}/img/item/${id}.png`;
    try {
        const img = await loadImage(url);
        return img;
    } catch (e) {
        throw new Error(`Failed to load image for item: ${id} (${url})`);
    }

}


module.exports = {
    name: 'duoq',
    description: 'Responde con los datos de un jugador de League of Legends!',
    options: [
        {
            name: 'playername',
            type: 3,
            description: 'Nombre#1234',
            required: true
        }
    ],



    async execute(interaction) {
        const versionsRes = await fetch("https://ddragon.leagueoflegends.com/api/versions.json");
        if (!versionsRes.ok) throw new Error(`Failed to fetch versions.json: ${versionsRes.status}`);
        const versions = await versionsRes.json();

        VERSION = versions[0]; // la versión más reciente es la primera del array

        allItems = await fetch(`https://ddragon.leagueoflegends.com/cdn/${VERSION}/data/es_ES/item.json`);
        if (!allItems.ok) throw new Error(`Failed to fetch item data: ${allItems.status}`);
        const itemsData = await allItems.json();
        const items = itemsData.data; // objeto con todos los items, clave es el ID del item


        await interaction.deferReply();

        try {
            const playerName = interaction.options.getString('playername');
            const embed = new EmbedBuilder()
                .setTitle(`Últimas partidas de ${playerName}`)
                .setColor(0x0099ff);
            const [summonerNameRaw, tagLineRaw] = playerName.split('#');

            if (!summonerNameRaw || !tagLineRaw) {
                return interaction.editReply('Formato inválido. Usa: Nombre#TAG (ej: sparkot#EUW).');
            }

            const summonerName = encodeURIComponent(summonerNameRaw);
            const tagLine = encodeURIComponent(tagLineRaw);

            // 1) Riot ID -> PUUID
            const accountUrl = `https://europe.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${summonerName}/${tagLine}`;
            const accRes = await fetch(accountUrl, {
                headers: { 'X-Riot-Token': process.env.riot_api_key }
            });

            if (!accRes.ok) {
                console.error('Account error:', accRes.status, await accRes.text());
                return interaction.editReply('No pude encontrar ese jugador (Account API).');
            }

            const account = await accRes.json();
            const puuid = account.puuid;

            console.log(`PUUID for ${playerName}: ${puuid}`);

            if (!puuid) {
                return interaction.editReply('No encontré el PUUID de ese jugador.');
            }

            // 2) Últimos 10 games ids
            const idsUrl = `https://europe.api.riotgames.com/lol/match/v5/matches/by-puuid/${puuid}/ids?start=0&count=10&queue=420`; // Solo clasificatorias solo solo
            const idsRes = await fetch(idsUrl, {
                headers: { 'X-Riot-Token': process.env.riot_api_key }
            });

            if (!idsRes.ok) {
                console.error('IDs error:', idsRes.status, await idsRes.text());
                return interaction.editReply('Error obteniendo el listado de partidas (Match IDs).');
            }

            const games = await idsRes.json(); // array de Ids de partidas

            if (!Array.isArray(games) || games.length === 0) {
                return interaction.editReply('No encontré partidas recientes para ese jugador.');
            }

            // 3) Detalles de cada partida
            const gamesDetails = await Promise.all(
                games.map(async (gameId) => {
                    const res = await fetch(`https://europe.api.riotgames.com/lol/match/v5/matches/${gameId}`, {
                        headers: { 'X-Riot-Token': process.env.riot_api_key }
                    });

                    if (!res.ok) {
                        console.error(`Match ${gameId} error:`, res.status, await res.text());
                        return null;
                    }

                    return res.json();
                })
            );

            const gamesInfo = gamesDetails
                .filter(Boolean)
                .map((game) => {
                    const participant = game.info?.participants?.find(p => p.puuid === puuid);
                    if (!participant) return null;

                    return {
                        champion: participant.championName,
                        kills: participant.kills,
                        deaths: participant.deaths,
                        assists: participant.assists,
                        win: participant.win,
                        items: [
                            participant.item0,
                            participant.item1,
                            participant.item2,
                            participant.item3,
                            participant.item4,
                            participant.item5,
                            participant.item6
                        ]
                    };
                })
                .filter(Boolean);

            const differentChampions = new Set();
            const itemIds = new Set();

            for (const g of gamesInfo) {
                if (g.champion) differentChampions.add(g.champion);

                for (const itemId of g.items) {
                    if (itemId && itemId !== 0) itemIds.add(itemId);
                }
            }

            // Cargar imágenes de campeones
            const championEntries = await Promise.all(
                [...differentChampions].map(async (champ) => {
                    try {
                        const img = await loadChampionImage(champ);
                        return [champ, img];
                    } catch {
                        return null;
                    }
                })
            );
            const championImages = new Map(championEntries.filter(Boolean)); // champion -> Image

            // Cargar imágenes de items
            const itemEntries = await Promise.all(
                [...itemIds].map(async (id) => {
                    try {
                        const img = await loadIconImage(id);
                        return [id, img];
                    } catch {
                        return null;
                    }
                })
            );
            const differentItems = new Map(itemEntries.filter(Boolean)); // itemId -> Image

            const width = 800;
            const rowHeight = 150;
            const height = 80 + gamesInfo.length * rowHeight;

            const canvas = createCanvas(width, height);
            const ctx = canvas.getContext("2d");

            ctx.fillStyle = "#333";
            ctx.fillRect(0, 0, width, height);

            ctx.fillStyle = "#fff";
            ctx.font = "30px Arial";
            ctx.fontWeight = "bold";
            ctx.fillText(`Últimas partidas de ${playerName}`, 20, 40);


            gamesInfo.forEach((game, i) => {
                x = 20;
                y = 60 + i * rowHeight;

                // fondo de la partida
                ctx.fillStyle = game.win ? "#1e2b5e" : "#7f4365";
                ctx.fillRect(x, y, width - 40, rowHeight - 20);

                const champImg = championImages.get(game.champion);
                if (champImg) {
                    ctx.drawImage(champImg, x + 10, y + 10, 80, 80);
                }

                const itemsCopy = [...game.items];
                const trinket = itemsCopy[6];

                const mainItems = itemsCopy.slice(0, 6).filter(Boolean).sort((a, b) => b - a);

                mainItems.forEach((itemId, index) => {
                    if (itemId) {
                        const itemImg = differentItems.get(itemId);
                        if (itemImg) {
                            ctx.drawImage(itemImg, x + 300 + index * 50, y + 40, 40, 40);
                        }
                    }
                });

                if (trinket) {
                    const trinketImg = differentItems.get(trinket);
                    if (trinketImg) {
                        ctx.drawImage(trinketImg, x + 300 + 6 * 50, y + 40, 40, 40);
                    }
                }

                // Resultado como titulo de la partida
                ctx.fillStyle = "#fff";
                ctx.font = "40px Arial";
                ctx.fontWeight = "bold";
                ctx.fillText(game.win ? "Victoria" : "Derrota", x + 100, y + 50);

                // Detalles de la partida
                ctx.font = "20px Arial";
                ctx.fillText(`${game.champion}`, x + 14, y + 115);
                ctx.fillText(`${game.kills}/${game.deaths}/${game
                    .assists}`, x + 120, y + 80);

            });


            // convertir a imagen
            const attachment = new AttachmentBuilder(canvas.toBuffer(), { name: "match-history.png" });

            // enviar a Discord
            await interaction.editReply({
                files: [attachment]
            });

        } catch (error) {
            console.error(error);
            // como hicimos deferReply, aquí también editReply
            return interaction.editReply('Hubo un error inesperado obteniendo las partidas.');
        }
    }
};