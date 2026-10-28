// ======================================================
// 🍟 פלאפל טייקון - IL | Tycoon Falafel - IL
// Discord.js v14 | Node.js 22
// ======================================================

const fs = require("node:fs");
const path = require("node:path");

const {
    Client,
    GatewayIntentBits,
    Partials,
    REST,
    Routes,
    SlashCommandBuilder,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder,
    ChannelType,
    PermissionFlagsBits,
} = require("discord.js");

// ======================================================
// ENVIRONMENT VARIABLES
// ======================================================

const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

if (!DISCORD_TOKEN || !CLIENT_ID || !GUILD_ID) {
    console.error("❌ חסרים משתני סביבה: DISCORD_TOKEN, CLIENT_ID, GUILD_ID");
    process.exit(1);
}

// ======================================================
// CLIENT
// ======================================================

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildModeration,
        GatewayIntentBits.GuildMessageReactions,
    ],
    partials: [
        Partials.Channel,
        Partials.Message,
        Partials.GuildMember,
        Partials.User,
    ],
});

// ======================================================
// DATABASE
// ======================================================

const DATA_FILE = path.join(__dirname, "falafel-data.json");

function loadData() {
    try {
        if (fs.existsSync(DATA_FILE)) {
            const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));

            return {
                config: parsed.config || {},
                tickets: parsed.tickets || {},
                ratings: parsed.ratings || {},
                giveaways: parsed.giveaways || {},
                drops: parsed.drops || {},
                verified: parsed.verified || {},
            };
        }
    } catch (error) {
        console.error("שגיאה בקריאת מסד הנתונים:", error);
    }

    return {
        config: {},
        tickets: {},
        ratings: {},
        giveaways: {},
        drops: {},
        verified: {},
    };
}

const db = loadData();

let saveTimer;

function saveData() {
    clearTimeout(saveTimer);

    saveTimer = setTimeout(() => {
        try {
            fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
        } catch (error) {
            console.error("שגיאה בשמירת הנתונים:", error);
        }
    }, 250);
}

function getConfig(guildId) {
    if (!db.config[guildId]) {
        db.config[guildId] = {
            welcomeChannel: null,
            logChannel: null,
            ticketCategory: null,
            ticketPanelChannel: null,
            verifyChannel: null,
            memberRole: null,
            staffRole: null,
            securityChannel: null,
            boostChannel: null,
            ratingChannel: null,
        };
    }

    return db.config[guildId];
}

// ======================================================
// HELPERS
// ======================================================

const COLORS = {
    main: 0xF1C40F,
    success: 0x2ECC71,
    error: 0xE74C3C,
    info: 0x3498DB,
    purple: 0x9B59B6,
};

function makeEmbed(title, description, color = COLORS.main) {
    return new EmbedBuilder()
        .setColor(color)
        .setTitle(title)
        .setDescription(description)
        .setFooter({ text: "Tycoon Falafel - IL" })
        .setTimestamp();
}

function isAdmin(member) {
    return member.permissions.has(PermissionFlagsBits.Administrator);
}

function isStaff(member, guildId) {
    const config = getConfig(guildId);

    return (
        member.permissions.has(PermissionFlagsBits.Administrator) ||
        (config.staffRole && member.roles.cache.has(config.staffRole))
    );
}

async function replyPrivate(interaction, content) {
    const payload = typeof content === "string"
        ? { content, ephemeral: true }
        : { ...content, ephemeral: true };

    try {
        if (interaction.deferred && !interaction.replied) {
            return await interaction.editReply({
                content: payload.content,
                embeds: payload.embeds,
                components: payload.components,
            });
        }

        if (interaction.replied || interaction.deferred) {
            return await interaction.followUp(payload);
        }

        return await interaction.reply(payload);
    } catch (error) {
        if (error.code !== 10062 && error.code !== 40060) {
            console.error("שגיאה בתגובה לאינטראקציה:", error);
        }
    }
}

async function sendLog(guild, embed) {
    const config = getConfig(guild.id);

    if (!config.logChannel) return;

    const channel = guild.channels.cache.get(config.logChannel);

    if (!channel || !channel.isTextBased()) return;

    try {
        await channel.send({ embeds: [embed] });
    } catch (error) {
        console.error("לא ניתן לשלוח לוג:", error.message);
    }
}

function safeName(name) {
    return name
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, "-")
        .replace(/-+/g, "-")
        .slice(0, 70) || "ticket";
}

// ======================================================
// SLASH COMMANDS
// ======================================================

const commands = [

    new SlashCommandBuilder()
        .setName("setup")
        .setDescription("הגדרת מערכות הבוט")
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    new SlashCommandBuilder()
        .setName("panel-tickets")
        .setDescription("יצירת פאנל טיקטים")
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    new SlashCommandBuilder()
        .setName("panel-verification")
        .setDescription("יצירת פאנל אימות")
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    new SlashCommandBuilder()
        .setName("panel-roles")
        .setDescription("יצירת פאנל בחירת רולים")
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addRoleOption(option =>
            option.setName("role1")
                .setDescription("הרול הראשון")
                .setRequired(true))
        .addRoleOption(option =>
            option.setName("role2")
                .setDescription("הרול השני")
                .setRequired(false))
        .addRoleOption(option =>
            option.setName("role3")
                .setDescription("הרול השלישי")
                .setRequired(false))
        .addRoleOption(option =>
            option.setName("role4")
                .setDescription("הרול הרביעי")
                .setRequired(false))
        .addRoleOption(option =>
            option.setName("role5")
                .setDescription("הרול החמישי")
                .setRequired(false)),

    new SlashCommandBuilder()
        .setName("say")
        .setDescription("שליחת הודעה בשם הבוט")
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addStringOption(option =>
            option.setName("message")
                .setDescription("ההודעה לשליחה")
                .setRequired(true)),

    new SlashCommandBuilder()
        .setName("embed")
        .setDescription("שליחת הודעה מעוצבת")
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addStringOption(option =>
            option.setName("title")
                .setDescription("כותרת")
                .setRequired(true))
        .addStringOption(option =>
            option.setName("description")
                .setDescription("תוכן ההודעה")
                .setRequired(true)),

    new SlashCommandBuilder()
        .setName("giveaway")
        .setDescription("יצירת הגרלה")
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addStringOption(option =>
            option.setName("prize")
                .setDescription("הפרס")
                .setRequired(true))
        .addIntegerOption(option =>
            option.setName("minutes")
                .setDescription("משך ההגרלה בדקות")
                .setMinValue(1)
                .setRequired(true)),

    new SlashCommandBuilder()
        .setName("drop")
        .setDescription("יצירת דרופ")
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addStringOption(option =>
            option.setName("prize")
                .setDescription("הפרס בדרופ")
                .setRequired(true)),

    new SlashCommandBuilder()
        .setName("ticket-stats")
        .setDescription("הצגת נתוני הטיקטים")
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

].map(command => command.toJSON());

// ======================================================
// REGISTER COMMANDS
// ======================================================

async function registerCommands() {
    const rest = new REST({ version: "10" }).setToken(DISCORD_TOKEN);

    await rest.put(
        Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
        { body: commands }
    );

    console.log("✅ פקודות הסלאש נרשמו בהצלחה");
}

// ======================================================
// SETUP PANEL
// ======================================================

async function showSetupMenu(interaction) {
    const embed = makeEmbed(
        "⚙️ הגדרות הבוט",
        "בחר מה ברצונך להגדיר בתפריט הבא."
    );

    const menu = new StringSelectMenuBuilder()
        .setCustomId("setup_choose_setting")
        .setPlaceholder("בחר הגדרה...")
        .addOptions(
            {
                label: "ערוץ ברוכים הבאים",
                value: "welcomeChannel",
                emoji: "👋",
            },
            {
                label: "ערוץ לוגים",
                value: "logChannel",
                emoji: "📋",
            },
            {
                label: "קטגוריית טיקטים",
                value: "ticketCategory",
                emoji: "🎫",
            },
            {
                label: "תפקיד צוות",
                value: "staffRole",
                emoji: "🛡️",
            },
            {
                label: "תפקיד חברים",
                value: "memberRole",
                emoji: "👥",
            },
            {
                label: "ערוץ אבטחה",
                value: "securityChannel",
                emoji: "🔒",
            },
            {
                label: "ערוץ בוסטים",
                value: "boostChannel",
                emoji: "🚀",
            },
            {
                label: "ערוץ דירוגים",
                value: "ratingChannel",
                emoji: "⭐",
            }
        );

    return replyPrivate(interaction, {
        embeds: [embed],
        components: [new ActionRowBuilder().addComponents(menu)],
    });
}

async function showSetupPicker(interaction, setting) {
    const config = getConfig(interaction.guild.id);

    if (setting.endsWith("Role")) {
        const menu = new StringSelectMenuBuilder()
            .setCustomId(`setup_role_${setting}`)
            .setPlaceholder("בחר תפקיד")
            .addOptions(
                interaction.guild.roles.cache
                    .filter(role => role.id !== interaction.guild.id)
                    .map(role => ({
                        label: role.name.slice(0, 100),
                        value: role.id,
                    }))
                    .slice(0, 25)
            );

        return replyPrivate(interaction, {
            content: "בחר תפקיד:",
            components: [new ActionRowBuilder().addComponents(menu)],
        });
    }

    if (setting === "ticketCategory") {
        const categories = interaction.guild.channels.cache
            .filter(channel => channel.type === ChannelType.GuildCategory)
            .map(channel => ({
                label: channel.name.slice(0, 100),
                value: channel.id,
            }))
            .slice(0, 25);

        if (!categories.length) {
            return replyPrivate(interaction, "לא נמצאו קטגוריות בשרת.");
        }

        const menu = new StringSelectMenuBuilder()
            .setCustomId("setup_channel_ticketCategory")
            .setPlaceholder("בחר קטגוריית טיקטים")
            .addOptions(categories);

        return replyPrivate(interaction, {
            content: "בחר קטגוריה:",
            components: [new ActionRowBuilder().addComponents(menu)],
        });
    }

    const channels = interaction.guild.channels.cache
        .filter(channel => channel.type === ChannelType.GuildText)
        .map(channel => ({
            label: channel.name.slice(0, 100),
            value: channel.id,
        }))
        .slice(0, 25);

    if (!channels.length) {
        return replyPrivate(interaction, "לא נמצאו ערוצי טקסט.");
    }

    const menu = new StringSelectMenuBuilder()
        .setCustomId(`setup_channel_${setting}`)
        .setPlaceholder("בחר ערוץ")
        .addOptions(channels);

    return replyPrivate(interaction, {
        content: "בחר ערוץ:",
        components: [new ActionRowBuilder().addComponents(menu)],
    });
}

// ======================================================
// TICKET PANEL
// ======================================================

async function createTicketPanel(interaction) {
    const embed = makeEmbed(
        "🎫 מרכז התמיכה",
        [
            "ברוכים הבאים למערכת התמיכה של **Tycoon Falafel - IL**!",
            "",
            "בחרו את סוג הפנייה המתאים לכם:",
            "",
            "👮 **בקשת צוות** — הגשת מועמדות לצוות.",
            "❓ **שאלה** — שאלה או בקשת עזרה.",
            "🐛 **דיווח באג** — דיווח על תקלה.",
            "🚨 **דיווח על משתמש** — דיווח לצוות.",
            "",
            "אנא פתחו פנייה אחת בלבד והמתינו למענה."
        ].join("\n")
    );

    const menu = new StringSelectMenuBuilder()
        .setCustomId("ticket_select")
        .setPlaceholder("בחרו סוג פנייה...")
        .addOptions(
            {
                label: "בקשת צוות",
                description: "הגשת מועמדות לצוות",
                value: "staff_application",
                emoji: "👮",
            },
            {
                label: "שאלה",
                description: "שאלה או בקשת עזרה",
                value: "question",
                emoji: "❓",
            },
            {
                label: "דיווח באג",
                description: "דיווח על תקלה",
                value: "bug",
                emoji: "🐛",
            },
            {
                label: "דיווח על משתמש",
                description: "דיווח פרטי לצוות",
                value: "report",
                emoji: "🚨",
            }
        );

    const channel = interaction.channel;

    await channel.send({
        embeds: [embed],
        components: [new ActionRowBuilder().addComponents(menu)],
    });

    const config = getConfig(interaction.guild.id);
    config.ticketPanelChannel = channel.id;
    saveData();

    return replyPrivate(interaction, "✅ פאנל הטיקטים נשלח בהצלחה.");
}

// ======================================================
// TICKET CREATION
// ======================================================

const ticketCreationLocks = new Set();

async function createTicket(interaction, type) {
    const guild = interaction.guild;
    const user = interaction.user;
    const lockKey = `${guild.id}:${user.id}`;

    // Acknowledge immediately to prevent Unknown interaction.
    try {
        await interaction.deferReply({ ephemeral: true });
    } catch (error) {
        if (error.code === 10062 || error.code === 40060) return;
        throw error;
    }

    if (ticketCreationLocks.has(lockKey)) {
        return replyPrivate(interaction, "⏳ פתיחת הטיקט שלך כבר מתבצעת.");
    }

    ticketCreationLocks.add(lockKey);

    try {
        const existing = Object.values(db.tickets).find(ticket =>
            ticket.guildId === guild.id &&
            ticket.userId === user.id &&
            !ticket.closed
        );

        if (existing) {
            const existingChannel = guild.channels.cache.get(existing.channelId);

            if (existingChannel) {
                return replyPrivate(
                    interaction,
                    `❌ כבר יש לך טיקט פתוח: ${existingChannel}`
                );
            }

            existing.closed = true;
            saveData();
        }

        const config = getConfig(guild.id);

        const typeNames = {
            staff_application: "בקשת-צוות",
            question: "שאלה",
            bug: "דיווח-באג",
            report: "דיווח-משתמש",
        };

        const name = `${typeNames[type] || "טיקט"}-${safeName(user.username)}`;

        const permissionOverwrites = [
            {
                id: guild.id,
                deny: [PermissionFlagsBits.ViewChannel],
            },
            {
                id: user.id,
                allow: [
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.SendMessages,
                    PermissionFlagsBits.ReadMessageHistory,
                    PermissionFlagsBits.AttachFiles,
                    PermissionFlagsBits.EmbedLinks,
                ],
            },
            {
                id: client.user.id,
                allow: [
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.SendMessages,
                    PermissionFlagsBits.ReadMessageHistory,
                    PermissionFlagsBits.ManageChannels,
                    PermissionFlagsBits.AttachFiles,
                ],
            },
        ];

        if (config.staffRole) {
            permissionOverwrites.push({
                id: config.staffRole,
                allow: [
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.SendMessages,
                    PermissionFlagsBits.ReadMessageHistory,
                    PermissionFlagsBits.ManageMessages,
                ],
            });
        }

        const channel = await guild.channels.create({
            name,
            type: ChannelType.GuildText,
            parent: config.ticketCategory || undefined,
            permissionOverwrites,
            topic: `ticket:${user.id}:${type}`,
        });

        db.tickets[channel.id] = {
            guildId: guild.id,
            channelId: channel.id,
            userId: user.id,
            username: user.username,
            type,
            createdAt: Date.now(),
            closed: false,
            claimedBy: null,
            messages: [],
        };

        saveData();

        const typeLabels = {
            staff_application: "בקשת צוות",
            question: "שאלה",
            bug: "דיווח באג",
            report: "דיווח על משתמש",
        };

        const embed = makeEmbed(
            `🎫 ${typeLabels[type] || "טיקט חדש"}`,
            [
                `שלום ${user},`,
                "",
                "הפנייה שלך נפתחה בהצלחה.",
                "צוות השרת יענה לך בהקדם.",
                "",
                "🤖 אפשר לשאול את עוזר ה-AI שאלות כאן.",
                "🔒 בסיום הטיפול אפשר לסגור את הטיקט בכפתור למטה."
            ].join("\n")
        );

        const buttons = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId("ticket_claim")
                .setLabel("קח אחריות")
                .setEmoji("🛡️")
                .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
                .setCustomId("ticket_close")
                .setLabel("סגור טיקט")
                .setEmoji("🔒")
                .setStyle(ButtonStyle.Danger)
        );

        await channel.send({
            content: `${user}`,
            embeds: [embed],
            components: [buttons],
        });

        await replyPrivate(interaction, `✅ הטיקט נפתח: ${channel}`);

        await sendLog(
            guild,
            makeEmbed(
                "🎫 טיקט חדש",
                `משתמש: ${user}\nערוץ: ${channel}\nסוג: ${typeLabels[type] || type}`,
                COLORS.info
            )
        );
    } catch (error) {
        console.error("שגיאה בפתיחת טיקט:", error);

        await replyPrivate(
            interaction,
            "❌ לא הצלחתי לפתוח טיקט. בדוק את ההרשאות של הבוט ואת קטגוריית הטיקטים."
        );
    } finally {
        ticketCreationLocks.delete(lockKey);
    }
}

// ======================================================
// TICKET TRANSCRIPT
// ======================================================

async function buildTranscript(channel) {
    const messages = [];
    let lastId;

    try {
        while (messages.length < 1000) {
            const batch = await channel.messages.fetch({
                limit: 100,
                ...(lastId ? { before: lastId } : {}),
            });

            if (!batch.size) break;

            messages.push(...batch.values());
            lastId = batch.last().id;

            if (batch.size < 100) break;
        }
    } catch (error) {
        console.error("שגיאה באיסוף תמלול:", error.message);
    }

    messages.reverse();

    const transcript = messages.map(message => {
        const timestamp = new Date(message.createdTimestamp).toLocaleString("he-IL");
        const content = message.content || "[ללא טקסט]";
        const attachments = [...message.attachments.values()]
            .map(attachment => attachment.url)
            .join(" ");

        return `[${timestamp}] ${message.author?.tag || "Unknown"}: ${content} ${attachments}`.trim();
    });

    return transcript.join("\n").slice(0, 190000);
}

// ======================================================
// CLOSE TICKET
// ======================================================

async function closeTicket(interaction) {
    const ticket = db.tickets[interaction.channel.id];

    if (!ticket || ticket.closed) {
        return replyPrivate(interaction, "הטיקט הזה כבר סגור.");
    }

    if (
        interaction.user.id !== ticket.userId &&
        !isStaff(interaction.member, interaction.guild.id)
    ) {
        return replyPrivate(interaction, "❌ רק פותח הטיקט או הצוות יכולים לסגור אותו.");
    }

    await replyPrivate(interaction, "🔒 הטיקט נסגר. התמלול נשמר.");

    ticket.closed = true;
    ticket.closedAt = Date.now();
    ticket.closedBy = interaction.user.id;

    saveData();

    const transcript = await buildTranscript(interaction.channel);
    const config = getConfig(interaction.guild.id);

    const transcriptChannel =
        (config.logChannel && interaction.guild.channels.cache.get(config.logChannel)) ||
        null;

    if (transcriptChannel && transcriptChannel.isTextBased()) {
        try {
            await transcriptChannel.send({
                embeds: [
                    makeEmbed(
                        "📄 תמלול טיקט",
                        `ערוץ: #${interaction.channel.name}\n` +
                        `נפתח על ידי: <@${ticket.userId}>\n` +
                        `נסגר על ידי: ${interaction.user}\n` +
                        `סוג: ${ticket.type}`,
                        COLORS.info
                    ),
                ],
                files: [
                    {
                        attachment: Buffer.from(transcript || "אין הודעות בטיקט.", "utf8"),
                        name: `transcript-${interaction.channel.id}.txt`,
                    },
                ],
            });
        } catch (error) {
            console.error("שגיאה בשליחת תמלול:", error.message);
        }
    }

    try {
        const ratingMenu = new StringSelectMenuBuilder()
            .setCustomId(`ticket_rating_${interaction.channel.id}`)
            .setPlaceholder("בחר דירוג מ-1 עד 5")
            .addOptions(
                { label: "⭐ 1 - גרוע", value: "1" },
                { label: "⭐⭐ 2 - לא טוב", value: "2" },
                { label: "⭐⭐⭐ 3 - סביר", value: "3" },
                { label: "⭐⭐⭐⭐ 4 - טוב", value: "4" },
                { label: "⭐⭐⭐⭐⭐ 5 - מצוין", value: "5" }
            );

        const user = await client.users.fetch(ticket.userId);

        await user.send({
            embeds: [
                makeEmbed(
                    "⭐ איך הייתה חוויית התמיכה?",
                    "נשמח אם תדרג את הטיפול שקיבלת."
                ),
            ],
            components: [new ActionRowBuilder().addComponents(ratingMenu)],
        });
    } catch {
        // User may have DMs disabled.
    }

    await sendLog(
        interaction.guild,
        makeEmbed(
            "🔒 טיקט נסגר",
            `פותח הטיקט: <@${ticket.userId}>\nנסגר על ידי: ${interaction.user}`,
            COLORS.error
        )
    );

    setTimeout(async () => {
        try {
            if (interaction.channel?.deletable) {
                await interaction.channel.delete("Ticket closed");
            }
        } catch (error) {
            console.error("שגיאה במחיקת טיקט:", error.message);
        }
    }, 5000);
}

// ======================================================
// TICKET RATING
// ======================================================

async function rateTicket(interaction, channelId, rating) {
    const ticket = db.tickets[channelId];

    if (!ticket) {
        return replyPrivate(interaction, "לא מצאתי את הטיקט הזה.");
    }

    if (interaction.user.id !== ticket.userId) {
        return replyPrivate(interaction, "הדירוג הזה לא שייך לך.");
    }

    if (db.ratings[channelId]) {
        return replyPrivate(interaction, "כבר דירגת את הטיקט הזה.");
    }

    db.ratings[channelId] = {
        guildId: ticket.guildId,
        userId: ticket.userId,
        rating: Number(rating),
        createdAt: Date.now(),
    };

    saveData();

    await replyPrivate(interaction, `תודה על הדירוג שלך! נתת ${rating}/5 ⭐`);

    const guild = client.guilds.cache.get(ticket.guildId);
    if (!guild) return;

    const config = getConfig(guild.id);
    const ratingChannel = config.ratingChannel
        ? guild.channels.cache.get(config.ratingChannel)
        : null;

    if (ratingChannel && ratingChannel.isTextBased()) {
        await ratingChannel.send({
            embeds: [
                makeEmbed(
                    "⭐ דירוג חדש",
                    `משתמש: <@${ticket.userId}>\nדירוג: **${rating}/5**\nסוג טיקט: ${ticket.type}`
                ),
            ],
        }).catch(() => {});
    }
}

// ======================================================
// GEMINI AI
// ======================================================

const aiBusy = new Set();
const aiCooldowns = new Map();

async function askTicketAI(message) {
    if (!GEMINI_API_KEY) return;

    const ticket = db.tickets[message.channel.id];

    if (!ticket || ticket.closed) return;
    if (message.author.bot) return;

    const now = Date.now();
    const last = aiCooldowns.get(message.channel.id) || 0;

    if (now - last < 2500) return;
    if (aiBusy.has(message.channel.id)) return;

    aiCooldowns.set(message.channel.id, now);
    aiBusy.add(message.channel.id);

    try {
        await message.channel.sendTyping();

        const history = await message.channel.messages.fetch({ limit: 12 });

        const conversation = [...history.values()]
            .reverse()
            .filter(msg => msg.content)
            .map(msg => ({
                role: msg.author.bot ? "model" : "user",
                parts: [{
                    text: `${msg.author.bot ? "Bot" : msg.author.username}: ${msg.content}`,
                }],
            }));

        const systemInstruction = [
            "אתה עוזר AI של שרת Discord בשם Tycoon Falafel - IL.",
            "ענה בעברית, בצורה ידידותית, ברורה וקצרה.",
            "אתה עוזר למשתמשים בשאלות כלליות ובתמיכה.",
            "אל תטען שאתה מנהל או איש צוות אמיתי.",
            "אל תחשוף מפתחות API, טוקנים או מידע פרטי.",
            "אם אינך יודע את התשובה, אמור זאת והצע לפנות לצוות.",
            "אין לך הרשאה לבצע פעולות בשרת בעצמך.",
        ].join("\n");

        // Gemini requires alternating user/model messages.
        const contents = [];
        for (const item of conversation) {
            const role = item.role;

            if (contents.length && contents[contents.length - 1].role === role) {
                contents[contents.length - 1].parts[0].text += "\n" + item.parts[0].text;
            } else {
                contents.push({
                    role,
                    parts: [{ text: item.parts[0].text }],
                });
            }
        }

        while (contents.length && contents[0].role !== "user") {
            contents.shift();
        }

        if (!contents.length) return;

        const endpoint =
            `https://generativelanguage.googleapis.com/v1beta/models/` +
            `${encodeURIComponent(GEMINI_MODEL)}:generateContent`;

        const response = await fetch(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": GEMINI_API_KEY,
            },
            body: JSON.stringify({
                systemInstruction: {
                    parts: [{ text: systemInstruction }],
                },
                contents,
                generationConfig: {
                    temperature: 0.7,
                    maxOutputTokens: 700,
                },
            }),
        });

        const result = await response.json();

        if (!response.ok) {
            console.error(
                "Gemini API error:",
                response.status,
                JSON.stringify(result).slice(0, 1500)
            );

            if (response.status === 429) {
                await message.reply("⏳ ה-AI עמוס כרגע. נסה שוב בעוד רגע.").catch(() => {});
            } else if (response.status === 404) {
                await message.reply(
                    "⚠️ מודל ה-AI לא זמין. בדוק את GEMINI_MODEL בהגדרות Render."
                ).catch(() => {});
            }

            return;
        }

        const answer = result.candidates?.[0]?.content?.parts
            ?.map(part => part.text || "")
            .join("\n")
            .trim();

        if (!answer) return;

        const chunks = answer.match(/[\s\S]{1,1900}/g) || [];

        for (const chunk of chunks.slice(0, 3)) {
            await message.channel.send(chunk);
        }
    } catch (error) {
        console.error("שגיאת Gemini:", error);
    } finally {
        aiBusy.delete(message.channel.id);
    }
}

// ======================================================
// VERIFICATION PANEL
// ======================================================

async function createVerifyPanel(interaction) {
    const embed = makeEmbed(
        "✅ אימות משתמשים",
        "לחצו על הכפתור למטה כדי לקבל גישה לשרת."
    );

    const button = new ButtonBuilder()
        .setCustomId("verify_member")
        .setLabel("אמת אותי")
        .setEmoji("✅")
        .setStyle(ButtonStyle.Success);

    await interaction.channel.send({
        embeds: [embed],
        components: [new ActionRowBuilder().addComponents(button)],
    });

    const config = getConfig(interaction.guild.id);
    config.verifyChannel = interaction.channel.id;
    saveData();

    return replyPrivate(interaction, "✅ פאנל האימות נשלח.");
}

// ======================================================
// ROLE PANEL - UP TO 5 ROLES
// ======================================================

async function createRolePanel(interaction) {
    const roles = [
        interaction.options.getRole("role1"),
        interaction.options.getRole("role2"),
        interaction.options.getRole("role3"),
        interaction.options.getRole("role4"),
        interaction.options.getRole("role5"),
    ].filter(Boolean);

    const uniqueRoles = [...new Map(roles.map(role => [role.id, role])).values()];

    if (!uniqueRoles.length || uniqueRoles.length > 5) {
        return replyPrivate(interaction, "אפשר לבחור בין רול אחד לחמישה רולים.");
    }

    const menu = new StringSelectMenuBuilder()
        .setCustomId("role_panel_select")
        .setPlaceholder("בחר את הרול שברצונך לקבל")
        .setMinValues(1)
        .setMaxValues(1)
        .addOptions(
            uniqueRoles.map(role => ({
                label: role.name.slice(0, 100),
                description: `קבלת הרול ${role.name}`.slice(0, 100),
                value: role.id,
            }))
        );

    const embed = makeEmbed(
        "🎭 פאנל בחירת רולים",
        [
            "בחרו מהרשימה את התפקיד שתרצו לקבל.",
            "",
            "לחיצה על האפשרות תעניק לכם את הרול המתאים.",
        ].join("\n")
    );

    await interaction.channel.send({
        embeds: [embed],
        components: [new ActionRowBuilder().addComponents(menu)],
    });

    await replyPrivate(interaction, "✅ פאנל הרולים נשלח בהצלחה.");
}

async function giveSelectedRole(interaction) {
    const roleId = interaction.values[0];
    const role = interaction.guild.roles.cache.get(roleId);

    if (!role) {
        return replyPrivate(interaction, "❌ הרול כבר לא קיים בשרת.");
    }

    if (role.id === interaction.guild.id || role.managed) {
        return replyPrivate(interaction, "❌ אי אפשר לקבל את הרול הזה דרך הפאנל.");
    }

    const botMember = interaction.guild.members.me;

    if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
        return replyPrivate(interaction, "❌ לבוט חסרה הרשאת Manage Roles.");
    }

    if (role.position >= botMember.roles.highest.position) {
        return replyPrivate(
            interaction,
            "❌ הרול נמצא מעל הרול הגבוה ביותר של הבוט. העבר את רול הבוט מעליו."
        );
    }

    try {
        await interaction.member.roles.add(role, "Role panel selection");

        return replyPrivate(
            interaction,
            `✅ קיבלת את הרול ${role} בהצלחה!`
        );
    } catch (error) {
        console.error("שגיאה בהענקת רול:", error);

        return replyPrivate(
            interaction,
            "❌ לא הצלחתי להעניק את הרול. בדוק את ההרשאות ואת סדר הרולים."
        );
    }
}

// ======================================================
// GIVEAWAYS
// ======================================================

const giveawayEnding = new Set();

async function createGiveaway(interaction, prize, minutes) {
    const endsAt = Date.now() + minutes * 60 * 1000;

    const embed = makeEmbed(
        "🎉 הגרלה חדשה!",
        [
            `🎁 **פרס:** ${prize}`,
            "",
            `👤 **מארגן:** ${interaction.user}`,
            `⏰ **מסתיימת:** <t:${Math.floor(endsAt / 1000)}:R>`,
            "",
            "לחצו על הכפתור כדי להשתתף!",
        ].join("\n")
    );

    const button = new ButtonBuilder()
        .setCustomId("giveaway_join")
        .setLabel("השתתפות בהגרלה")
        .setEmoji("🎉")
        .setStyle(ButtonStyle.Success);

    const message = await interaction.channel.send({
        embeds: [embed],
        components: [new ActionRowBuilder().addComponents(button)],
    });

    db.giveaways[message.id] = {
        guildId: interaction.guild.id,
        channelId: interaction.channel.id,
        messageId: message.id,
        prize,
        hostId: interaction.user.id,
        endsAt,
        participants: [],
        ended: false,
    };

    saveData();
    scheduleGiveaway(message.id);

    return replyPrivate(interaction, "✅ ההגרלה נוצרה בהצלחה.");
}

function scheduleGiveaway(messageId) {
    const giveaway = db.giveaways[messageId];

    if (!giveaway || giveaway.ended) return;

    const delay = Math.max(0, giveaway.endsAt - Date.now());

    setTimeout(() => {
        endGiveaway(messageId).catch(console.error);
    }, Math.min(delay, 2147483647));
}

async function endGiveaway(messageId) {
    const giveaway = db.giveaways[messageId];

    if (!giveaway || giveaway.ended || giveawayEnding.has(messageId)) return;

    giveawayEnding.add(messageId);

    try {
        if (Date.now() < giveaway.endsAt) {
            scheduleGiveaway(messageId);
            return;
        }

        giveaway.ended = true;
        saveData();

        const guild = client.guilds.cache.get(giveaway.guildId);
        const channel = guild?.channels.cache.get(giveaway.channelId);

        if (!channel || !channel.isTextBased()) return;

        let message;

        try {
            message = await channel.messages.fetch(messageId);
        } catch {
            return;
        }

        const participants = giveaway.participants || [];

        const winner = participants.length
            ? participants[Math.floor(Math.random() * participants.length)]
            : null;

        const embed = makeEmbed(
            "🏆 ההגרלה הסתיימה!",
            [
                `🎁 **פרס:** ${giveaway.prize}`,
                winner ? `🎉 **הזוכה:** <@${winner}>` : "😔 לא היו משתתפים בהגרלה.",
                `👥 **משתתפים:** ${participants.length}`,
            ].join("\n"),
            COLORS.success
        );

        await message.edit({
            embeds: [embed],
            components: [],
        });

        if (winner) {
            await channel.send(`🎉 מזל טוב <@${winner}>! זכית ב־**${giveaway.prize}**!`);
        }
    } finally {
        giveawayEnding.delete(messageId);
    }
}

// ======================================================
// DROPS
// ======================================================

async function createDrop(interaction, prize) {
    const embed = makeEmbed(
        "🎁 DROP!",
        [
            `הפרס: **${prize}**`,
            "",
            "הראשון שלוחץ על הכפתור זוכה!",
        ].join("\n")
    );

    const button = new ButtonBuilder()
        .setCustomId("drop_claim")
        .setLabel("קח את הפרס!")
        .setEmoji("🎁")
        .setStyle(ButtonStyle.Success);

    const message = await interaction.channel.send({
        embeds: [embed],
        components: [new ActionRowBuilder().addComponents(button)],
    });

    db.drops[message.id] = {
        guildId: interaction.guild.id,
        channelId: interaction.channel.id,
        prize,
        winnerId: null,
        createdAt: Date.now(),
    };

    saveData();

    return replyPrivate(interaction, "✅ הדרופ נשלח.");
}

// ======================================================
// ANTI-SPAM
// ======================================================

const spamMessages = new Map();

client.on("messageCreate", async message => {
    if (!message.guild || message.author.bot) return;

    const ticket = db.tickets[message.channel.id];

    if (ticket && !ticket.closed && GEMINI_API_KEY) {
        askTicketAI(message).catch(console.error);
    }

    if (isStaff(message.member, message.guild.id)) return;

    const key = `${message.guild.id}:${message.author.id}`;
    const now = Date.now();

    const recent = (spamMessages.get(key) || [])
        .filter(timestamp => now - timestamp < 6000);

    recent.push(now);
    spamMessages.set(key, recent);

    if (recent.length >= 6) {
        try {
            await message.member.timeout(
                30 * 1000,
                "Anti-spam: too many messages"
            );

            await message.channel.send(
                `⚠️ ${message.author}, האט קצת. זוהתה שליחת הודעות מהירה מדי.`
            );

            await sendLog(
                message.guild,
                makeEmbed(
                    "🚨 Anti-Spam",
                    `משתמש: ${message.author}\nערוץ: ${message.channel}\nפעולה: Timeout ל-30 שניות`,
                    COLORS.error
                )
            );
        } catch (error) {
            console.error("שגיאת Anti-Spam:", error.message);
        }

        spamMessages.set(key, []);
    }
});

// ======================================================
// BASIC ANTI-NUKE LOGGING
// ======================================================

const destructiveActions = new Map();

client.on("guildAuditLogEntryCreate", async (entry, guild) => {
    const suspiciousTypes = [
        12, // ChannelDelete
        13, // ChannelCreate
        14, // ChannelUpdate
        20, // RoleDelete
        21, // RoleCreate
        22, // RoleUpdate
        30, // MemberBanAdd
        31, // MemberBanRemove
    ];

    if (!suspiciousTypes.includes(entry.action)) return;

    const executorId = entry.executorId;
    if (!executorId || executorId === client.user.id) return;

    const executor = await guild.members.fetch(executorId).catch(() => null);

    if (!executor) return;

    if (executor.permissions.has(PermissionFlagsBits.Administrator)) {
        // Log admin actions too; no automatic punishment.
    }

    const now = Date.now();
    const recent = (destructiveActions.get(executorId) || [])
        .filter(timestamp => now - timestamp < 15000);

    recent.push(now);
    destructiveActions.set(executorId, recent);

    await sendLog(
        guild,
        makeEmbed(
            "🔒 אירוע אבטחה",
            `מבצע הפעולה: <@${executorId}>\n` +
            `פעולת Audit Log: ${entry.action}\n` +
            `מספר פעולות ב-15 שניות: ${recent.length}`,
            COLORS.error
        )
    );

    const config = getConfig(guild.id);

    if (config.securityChannel) {
        const channel = guild.channels.cache.get(config.securityChannel);

        if (channel && channel.isTextBased()) {
            await channel.send({
                embeds: [
                    makeEmbed(
                        "🚨 התראת אבטחה",
                        `נרשמה פעולה חשודה של <@${executorId}>.\n` +
                        `מספר פעולות ב-15 שניות: ${recent.length}`,
                        COLORS.error
                    ),
                ],
            }).catch(() => {});
        }
    }
});

// ======================================================
// WELCOME / LEAVE / BOOST
// ======================================================

client.on("guildMemberAdd", async member => {
    const config = getConfig(member.guild.id);

    if (config.welcomeChannel) {
        const channel = member.guild.channels.cache.get(config.welcomeChannel);

        if (channel && channel.isTextBased()) {
            await channel.send({
                embeds: [
                    makeEmbed(
                        "👋 ברוכים הבאים!",
                        `ברוך הבא ${member} לשרת **Tycoon Falafel - IL**!\n` +
                        `אתה המשתמש מספר **${member.guild.memberCount}** שלנו.`
                    ),
                ],
            }).catch(() => {});
        }
    }

    await sendLog(
        member.guild,
        makeEmbed(
            "👋 משתמש הצטרף",
            `משתמש: ${member.user.tag}\nID: ${member.id}`,
            COLORS.success
        )
    );
});

client.on("guildMemberRemove", async member => {
    await sendLog(
        member.guild,
        makeEmbed(
            "👋 משתמש עזב",
            `משתמש: ${member.user.tag}\nID: ${member.id}`,
            COLORS.error
        )
    );
});

client.on("guildMemberUpdate", async (oldMember, newMember) => {
    if (!oldMember.premiumSince && newMember.premiumSince) {
        const config = getConfig(newMember.guild.id);

        if (config.boostChannel) {
            const channel = newMember.guild.channels.cache.get(config.boostChannel);

            if (channel && channel.isTextBased()) {
                await channel.send({
                    embeds: [
                        makeEmbed(
                            "🚀 תודה על הבוסט!",
                            `תודה רבה ${newMember} על חיזוק השרת! ❤️`,
                            COLORS.purple
                        ),
                    ],
                }).catch(() => {});
            }
        }
    }
});

// ======================================================
// INTERACTION HANDLER
// ======================================================

const handledInteractions = new Set();

client.on("interactionCreate", async interaction => {
    if (handledInteractions.has(interaction.id)) return;

    handledInteractions.add(interaction.id);

    setTimeout(() => {
        handledInteractions.delete(interaction.id);
    }, 60000);

    try {
        // ---------------- SLASH COMMANDS ----------------

        if (interaction.isChatInputCommand()) {
            if (interaction.commandName === "setup") {
                return showSetupMenu(interaction);
            }

            if (interaction.commandName === "panel-tickets") {
                return createTicketPanel(interaction);
            }

            if (interaction.commandName === "panel-verification") {
                return createVerifyPanel(interaction);
            }

            if (interaction.commandName === "panel-roles") {
                return createRolePanel(interaction);
            }

            if (interaction.commandName === "say") {
                const message = interaction.options.getString("message", true);

                await interaction.channel.send({ content: message });
                return replyPrivate(interaction, "✅ ההודעה נשלחה.");
            }

            if (interaction.commandName === "embed") {
                const title = interaction.options.getString("title", true);
                const description = interaction.options.getString("description", true);

                await interaction.channel.send({
                    embeds: [makeEmbed(title, description)],
                });

                return replyPrivate(interaction, "✅ ההודעה המעוצבת נשלחה.");
            }

            if (interaction.commandName === "giveaway") {
                const prize = interaction.options.getString("prize", true);
                const minutes = interaction.options.getInteger("minutes", true);

                return createGiveaway(interaction, prize, minutes);
            }

            if (interaction.commandName === "drop") {
                const prize = interaction.options.getString("prize", true);

                return createDrop(interaction, prize);
            }

            if (interaction.commandName === "ticket-stats") {
                const tickets = Object.values(db.tickets)
                    .filter(ticket => ticket.guildId === interaction.guild.id);

                const open = tickets.filter(ticket => !ticket.closed).length;
                const closed = tickets.filter(ticket => ticket.closed).length;

                const ratings = Object.values(db.ratings)
                    .filter(rating => rating.guildId === interaction.guild.id);

                const average = ratings.length
                    ? (
                        ratings.reduce((sum, rating) => sum + rating.rating, 0) /
                        ratings.length
                    ).toFixed(2)
                    : "אין דירוגים";

                return replyPrivate(interaction, {
                    embeds: [
                        makeEmbed(
                            "📊 נתוני טיקטים",
                            `🎫 טיקטים בסך הכול: **${tickets.length}**\n` +
                            `🟢 טיקטים פתוחים: **${open}**\n` +
                            `🔒 טיקטים סגורים: **${closed}**\n` +
                            `⭐ מספר דירוגים: **${ratings.length}**\n` +
                            `📈 דירוג ממוצע: **${average}**`
                        ),
                    ],
                });
            }
        }

        // ---------------- SELECT MENUS ----------------

        if (interaction.isStringSelectMenu()) {
            if (interaction.customId === "ticket_select") {
                return createTicket(interaction, interaction.values[0]);
            }

            if (interaction.customId === "role_panel_select") {
                return giveSelectedRole(interaction);
            }

            if (interaction.customId === "setup_choose_setting") {
                return showSetupPicker(interaction, interaction.values[0]);
            }

            if (interaction.customId.startsWith("setup_role_")) {
                const setting = interaction.customId.replace("setup_role_", "");
                const config = getConfig(interaction.guild.id);

                config[setting] = interaction.values[0];
                saveData();

                return replyPrivate(interaction, "✅ התפקיד נשמר בהצלחה.");
            }

            if (interaction.customId.startsWith("setup_channel_")) {
                const setting = interaction.customId.replace("setup_channel_", "");
                const config = getConfig(interaction.guild.id);

                config[setting] = interaction.values[0];
                saveData();

                return replyPrivate(interaction, "✅ הערוץ נשמר בהצלחה.");
            }

            if (interaction.customId.startsWith("ticket_rating_")) {
                const channelId = interaction.customId.replace("ticket_rating_", "");
                const rating = interaction.values[0];

                return rateTicket(interaction, channelId, rating);
            }
        }

        // ---------------- BUTTONS ----------------

        if (interaction.isButton()) {
            if (interaction.customId === "verify_member") {
                const config = getConfig(interaction.guild.id);

                if (!config.memberRole) {
                    return replyPrivate(
                        interaction,
                        "❌ לא הוגדר תפקיד חברים. השתמש בפקודה /setup."
                    );
                }

                const role = interaction.guild.roles.cache.get(config.memberRole);

                if (!role) {
                    return replyPrivate(interaction, "❌ תפקיד האימות לא קיים.");
                }

                const botMember = interaction.guild.members.me;

                if (
                    !botMember.permissions.has(PermissionFlagsBits.ManageRoles) ||
                    role.position >= botMember.roles.highest.position
                ) {
                    return replyPrivate(
                        interaction,
                        "❌ לבוט אין הרשאה להעניק את התפקיד. בדוק את סדר הרולים."
                    );
                }

                try {
                    await interaction.member.roles.add(role, "Verification");

                    db.verified[`${interaction.guild.id}:${interaction.user.id}`] = Date.now();
                    saveData();

                    return replyPrivate(interaction, "✅ אומתת בהצלחה! ברוך הבא לשרת.");
                } catch (error) {
                    console.error("שגיאת אימות:", error);

                    return replyPrivate(interaction, "❌ לא הצלחתי לאמת אותך.");
                }
            }

            if (interaction.customId === "ticket_claim") {
                const ticket = db.tickets[interaction.channel.id];

                if (!ticket || ticket.closed) {
                    return replyPrivate(interaction, "הטיקט לא זמין.");
                }

                if (!isStaff(interaction.member, interaction.guild.id)) {
                    return replyPrivate(interaction, "❌ רק צוות יכול לקחת אחריות על טיקט.");
                }

                if (ticket.claimedBy) {
                    return replyPrivate(
                        interaction,
                        `הטיקט כבר נלקח על ידי <@${ticket.claimedBy}>.`
                    );
                }

                ticket.claimedBy = interaction.user.id;
                saveData();

                await interaction.channel.send({
                    embeds: [
                        makeEmbed(
                            "🛡️ טיקט בטיפול",
                            `הטיקט נלקח לטיפול על ידי ${interaction.user}.`,
                            COLORS.success
                        ),
                    ],
                });

                return replyPrivate(interaction, "✅ הטיקט הועבר לאחריותך.");
            }

            if (interaction.customId === "ticket_close") {
                return closeTicket(interaction);
            }

            if (interaction.customId === "giveaway_join") {
                const giveaway = db.giveaways[interaction.message.id];

                if (!giveaway || giveaway.ended) {
                    return replyPrivate(interaction, "ההגרלה כבר הסתיימה.");
                }

                if (Date.now() >= giveaway.endsAt) {
                    return replyPrivate(interaction, "ההגרלה הסתיימה, התוצאות מתעדכנות.");
                }

                if (giveaway.participants.includes(interaction.user.id)) {
                    return replyPrivate(interaction, "כבר נרשמת להגרלה!");
                }

                giveaway.participants.push(interaction.user.id);
                saveData();

                return replyPrivate(interaction, "🎉 נרשמת בהצלחה להגרלה!");
            }

            if (interaction.customId === "drop_claim") {
                const drop = db.drops[interaction.message.id];

                if (!drop) {
                    return replyPrivate(interaction, "הדרופ לא נמצא.");
                }

                if (drop.winnerId) {
                    return replyPrivate(
                        interaction,
                        `הדרופ כבר נתפס על ידי <@${drop.winnerId}>.`
                    );
                }

                drop.winnerId = interaction.user.id;
                saveData();

                const embed = makeEmbed(
                    "🏆 הדרופ נתפס!",
                    `🎁 פרס: **${drop.prize}**\n🎉 זוכה: ${interaction.user}`,
                    COLORS.success
                );

                await interaction.message.edit({
                    embeds: [embed],
                    components: [],
                });

                return replyPrivate(interaction, "🎉 זכית בדרופ! פנה לצוות לקבלת הפרס.");
            }
        }
    } catch (error) {
        console.error("שגיאה בטיפול באינטראקציה:", error);

        if (interaction.isRepliable()) {
            await replyPrivate(
                interaction,
                "❌ אירעה שגיאה. בדוק את הלוגים ואת הרשאות הבוט."
            );
        }
    }
});

// ======================================================
// READY
// ======================================================

client.once("ready", async () => {
    console.log(`✅ הבוט מחובר בתור ${client.user.tag}`);
    console.log(`🤖 Gemini model: ${GEMINI_MODEL}`);

    for (const messageId of Object.keys(db.giveaways)) {
        scheduleGiveaway(messageId);
    }

    for (const guild of client.guilds.cache.values()) {
        getConfig(guild.id);
    }

    saveData();
});

// ======================================================
// START
// ======================================================

(async () => {
    try {
        await registerCommands();
        await client.login(DISCORD_TOKEN);
    } catch (error) {
        console.error("❌ הבוט לא הצליח לעלות:", error);
        process.exit(1);
    }
})();
