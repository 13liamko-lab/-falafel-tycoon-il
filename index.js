// ================================================
// 🍟 פלאפל טייקון - IL | Tycoon Falafel - IL
// Discord.js v14 | Node.js 22
// ================================================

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
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  ChannelType,
  PermissionFlagsBits
} = require("discord.js");

const fs = require("node:fs");
const path = require("node:path");

// ================================================
// ⚙️ הגדרות
// ================================================

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const AI_MODEL = process.env.AI_MODEL || "gpt-5.5";

const BRAND = "פלאפל טייקון - IL";
const BIO = "Tycoon Falafel - IL";
const COLOR = 0xFF8C00;

const DATA_DIR = process.env.DATA_DIR || __dirname;
const DATA_FILE = path.join(DATA_DIR, "falafel-data.json");

if (!TOKEN || !CLIENT_ID || !GUILD_ID) {
  console.error(
    "❌ חסרים משתני סביבה: DISCORD_TOKEN, CLIENT_ID, GUILD_ID"
  );
  process.exit(1);
}

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// ================================================
// 💾 שמירת נתונים
// ================================================

function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const loaded = JSON.parse(
        fs.readFileSync(DATA_FILE, "utf8")
      );

      return {
        config: {},
        tickets: {},
        ratings: {},
        giveaways: {},
        drops: {},
        verified: {},
        ...loaded
      };
    }
  } catch (error) {
    console.error(
      "שגיאה בטעינת הנתונים:",
      error.message
    );
  }

  return {
    config: {},
    tickets: {},
    ratings: {},
    giveaways: {},
    drops: {},
    verified: {}
  };
}

let db = loadData();
let saveTimer;

function saveData() {
  clearTimeout(saveTimer);

  saveTimer = setTimeout(() => {
    try {
      const temp = DATA_FILE + ".tmp";

      fs.writeFileSync(
        temp,
        JSON.stringify(db, null, 2)
      );

      fs.renameSync(temp, DATA_FILE);
    } catch (error) {
      console.error(
        "שגיאה בשמירת הנתונים:",
        error.message
      );
    }
  }, 250);
}

function getConfig(guildId) {
  if (!db.config[guildId]) {
    db.config[guildId] = {};
  }

  const defaults = {
    welcomeChannel: "",
    logChannel: "",
    ticketCategory: "",
    ticketPanelChannel: "",
    verifyChannel: "",
    memberRole: "",
    staffRole: "",
    securityChannel: "",
    boostChannel: "",
    ratingChannel: ""
  };

  db.config[guildId] = {
    ...defaults,
    ...db.config[guildId]
  };

  return db.config[guildId];
}

// ================================================
// 🤖 יצירת הבוט
// ================================================

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration
  ],

  partials: [
    Partials.Channel,
    Partials.Message,
    Partials.GuildMember
  ]
});

const activeTickets = new Map();
const spamMessages = new Map();
const destructiveActions = new Map();
const runningTimers = new Map();
const aiBusy = new Set();
const aiCooldowns = new Map();

// ================================================
// 🟠 עיצוב אחיד לכל ה־Embeds
// ================================================

function makeEmbed(title, description, guild) {
  const avatar = client.user?.displayAvatarURL({
    size: 128
  });

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(title)
    .setDescription(description)
    .setFooter({
      text: BRAND,
      ...(avatar ? { iconURL: avatar } : {})
    })
    .setTimestamp();

  // תמונת הפרופיל של הבוט בכל Embed
  if (avatar) {
    embed.setThumbnail(avatar);
  }

  return embed;
}

async function fetchTextChannel(guild, id) {
  if (!id) return null;

  const channel = await guild.channels
    .fetch(id)
    .catch(() => null);

  return channel?.isTextBased() ? channel : null;
}

async function sendLog(
  guild,
  title,
  description,
  files = []
) {
  try {
    const config = getConfig(guild.id);

    const channel = await fetchTextChannel(
      guild,
      config.logChannel
    );

    if (!channel) return;

    await channel.send({
      embeds: [
        makeEmbed(title, description, guild)
      ],
      files
    });
  } catch (error) {
    console.error(
      "שגיאה בשליחת לוג:",
      error.message
    );
  }
}

async function sendSecurityLog(
  guild,
  title,
  description
) {
  const config = getConfig(guild.id);

  const channel = await fetchTextChannel(
    guild,
    config.securityChannel || config.logChannel
  );

  if (!channel) return;

  await channel.send({
    embeds: [
      makeEmbed(title, description, guild)
    ]
  }).catch(() => null);
}

function isAdmin(member) {
  return Boolean(
    member?.permissions?.has(
      PermissionFlagsBits.Administrator
    )
  );
}

function isStaff(member) {
  const config = getConfig(member.guild.id);

  return (
    isAdmin(member) ||
    Boolean(
      config.staffRole &&
      member.roles.cache.has(config.staffRole)
    )
  );
}

async function replyPrivate(interaction, content) {
  const payload = {
    content,
    ephemeral: true
  };

  if (interaction.replied || interaction.deferred) {
    return interaction.followUp(payload);
  }

  return interaction.reply(payload);
}

// ================================================
// ⚙️ אפשרויות מערכת ההגדרות
// ================================================

const configOptions = [
  {
    label: "חדר ברוכים הבאים",
    value: "welcomeChannel",
    kind: "channel"
  },
  {
    label: "חדר לוגים",
    value: "logChannel",
    kind: "channel"
  },
  {
    label: "קטגוריית טיקטים",
    value: "ticketCategory",
    kind: "category"
  },
  {
    label: "חדר פאנל טיקטים",
    value: "ticketPanelChannel",
    kind: "channel"
  },
  {
    label: "חדר פאנל אימות",
    value: "verifyChannel",
    kind: "channel"
  },
  {
    label: "תפקיד חבר מאומת",
    value: "memberRole",
    kind: "role"
  },
  {
    label: "תפקיד צוות",
    value: "staffRole",
    kind: "role"
  },
  {
    label: "חדר אבטחה",
    value: "securityChannel",
    kind: "channel"
  },
  {
    label: "חדר בוסטים",
    value: "boostChannel",
    kind: "channel"
  },
  {
    label: "חדר דירוגים",
    value: "ratingChannel",
    kind: "channel"
  }
];

// ================================================
// 📋 פקודות הבוט
// ================================================

const commands = [

  new SlashCommandBuilder()
    .setName("setup")
    .setDescription("פתיחת תפריט הגדרות הבוט")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    ),

  new SlashCommandBuilder()
    .setName("panel-tickets")
    .setDescription("פרסום פאנל הטיקטים בחדר הנוכחי")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    ),

  new SlashCommandBuilder()
    .setName("panel-verification")
    .setDescription("פרסום פאנל האימות בחדר הנוכחי")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    ),

  new SlashCommandBuilder()
    .setName("say")
    .setDescription("שליחת הודעה בשם הבוט")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .addChannelOption(option =>
      option
        .setName("channel")
        .setDescription("חדר היעד")
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName("message")
        .setDescription("תוכן ההודעה")
        .setRequired(true)
        .setMaxLength(2000)
    ),

  new SlashCommandBuilder()
    .setName("embed")
    .setDescription("שליחת הודעה מעוצבת כתומה")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .addChannelOption(option =>
      option
        .setName("channel")
        .setDescription("חדר היעד")
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName("title")
        .setDescription("כותרת")
        .setRequired(true)
        .setMaxLength(256)
    )
    .addStringOption(option =>
      option
        .setName("message")
        .setDescription("תוכן ההודעה")
        .setRequired(true)
        .setMaxLength(4000)
    ),

  new SlashCommandBuilder()
    .setName("giveaway")
    .setDescription("יצירת הגרלה")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.ManageGuild
    )
    .addStringOption(option =>
      option
        .setName("prize")
        .setDescription("הפרס")
        .setRequired(true)
        .setMaxLength(200)
    )
    .addIntegerOption(option =>
      option
        .setName("minutes")
        .setDescription("משך בדקות")
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(10080)
    )
    .addIntegerOption(option =>
      option
        .setName("winners")
        .setDescription("מספר זוכים")
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(20)
    ),

  new SlashCommandBuilder()
    .setName("drop")
    .setDescription("יצירת דרופ")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.ManageGuild
    )
    .addStringOption(option =>
      option
        .setName("prize")
        .setDescription("הפרס בדרופ")
        .setRequired(true)
        .setMaxLength(200)
    ),

  new SlashCommandBuilder()
    .setName("ticket-stats")
    .setDescription("צפייה בנתוני דירוגי השירות")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.ManageGuild
    )

].map(command => command.toJSON());

// ================================================
// 🚀 הפעלת הבוט ורישום פקודות
// ================================================

client.once("ready", async () => {
  console.log(`🍟 ${BRAND} הופעל!`);
  console.log(`🤖 מחובר בתור ${client.user.tag}`);
  console.log(`📝 ${BIO}`);

  client.user.setPresence({
    activities: [
      {
        name: "פלאפל טייקון 🍟",
        type: 3
      }
    ],
    status: "online"
  });

  try {
    const rest = new REST({
      version: "10"
    }).setToken(TOKEN);

    await rest.put(
      Routes.applicationGuildCommands(
        CLIENT_ID,
        GUILD_ID
      ),
      {
        body: commands
      }
    );

    console.log("✅ הפקודות נרשמו בהצלחה!");
  } catch (error) {
    console.error(
      "שגיאה ברישום פקודות:",
      error
    );
  }

  for (const id of Object.keys(db.giveaways)) {
    scheduleGiveaway(id);
  }

  console.log("🎉 בדיקת הגרלות פעילות הושלמה.");
});

// ================================================
// 👋 וולקאם, עזיבה ובוסט
// ================================================

client.on("guildMemberAdd", async member => {
  const config = getConfig(member.guild.id);

  const channel = await fetchTextChannel(
    member.guild,
    config.welcomeChannel
  );

  if (channel) {
    await channel.send({
      content: `${member}`,
      embeds: [
        makeEmbed(
          "🍟 ברוכים הבאים לפלאפל טייקון!",
          [
            `👋 איזה כיף שהצטרפת, **${member.user.username}**!`,
            "",
            "📜 מומלץ לקרוא את החוקים ולהשלים את תהליך האימות.",
            `👥 מספר חברים בקהילה: **${member.guild.memberCount}**`,
            "",
            "🟠 מאחלים לך חוויה מעולה בקהילה!"
          ].join("\n"),
          member.guild
        )
      ]
    }).catch(() => null);
  }

  await sendLog(
    member.guild,
    "👋 חבר חדש הצטרף",
    `משתמש: ${member.user.tag}\nמזהה: ${member.id}`
  );
});

client.on("guildMemberRemove", async member => {
  await sendLog(
    member.guild,
    "🚪 חבר עזב את השרת",
    `משתמש: ${member.user.tag}`
  );
});

client.on(
  "guildMemberUpdate",
  async (oldMember, newMember) => {
    if (
      oldMember.premiumSince ||
      !newMember.premiumSince
    ) {
      return;
    }

    const config = getConfig(newMember.guild.id);

    const channel = await fetchTextChannel(
      newMember.guild,
      config.boostChannel
    );

    if (channel) {
      await channel.send({
        embeds: [
          makeEmbed(
            "💎 תודה על הבוסט!",
            [
              `תודה ענקית ל־${newMember} על התמיכה!`,
              "",
              "🟠 בזכותכם קהילת פלאפל טייקון ממשיכה לגדול.",
              "מעריכים אתכם מאוד 🍟"
            ].join("\n"),
            newMember.guild
          )
        ]
      }).catch(() => null);
    }

    await sendLog(
      newMember.guild,
      "💎 בוסט חדש",
      `${newMember.user.tag} נתן בוסט לשרת.`
    );
  }
);

// ================================================
// ⚙️ תפריט הגדרות — בחירה בלי IDs
// ================================================

async function showSetupMenu(interaction, update = false) {
  const current = getConfig(interaction.guild.id);

  const description = configOptions.map(item => {
    const id = current[item.value];
    let currentText = "לא הוגדר";

    if (id) {
      currentText = item.kind === "role"
        ? `<@&${id}>`
        : `<#${id}>`;
    }

    return `• **${item.label}:** ${currentText}`;
  }).join("\n");

  const menu = new StringSelectMenuBuilder()
    .setCustomId("setup_choose_setting")
    .setPlaceholder("בחרו מה להגדיר...")
    .addOptions(
      configOptions.map(item => ({
        label: item.label,
        value: item.value,
        description: item.kind === "role"
          ? "בחירת תפקיד מהשרת"
          : item.kind === "category"
            ? "בחירת קטגוריה מהשרת"
            : "בחירת חדר מהשרת"
      }))
    );

  const payload = {
    embeds: [
      makeEmbed(
        "⚙️ מרכז ההגדרות",
        [
          "בחרו הגדרה מהתפריט, ואז בחרו את החדר / התפקיד / הקטגוריה ישירות מהרשימה.",
          "",
          description,
          "",
          "🟠 אין צורך להעתיק או להקליד מזהים."
        ].join("\n"),
        interaction.guild
      )
    ],
    components: [
      new ActionRowBuilder().addComponents(menu)
    ]
  };

  if (update) {
    return interaction.update(payload);
  }

  return interaction.reply({
    ...payload,
    ephemeral: true
  });
}

async function showSetupPicker(interaction, setting) {
  const option = configOptions.find(
    item => item.value === setting
  );

  if (!option) {
    return replyPrivate(
      interaction,
      "❌ ההגדרה לא נמצאה."
    );
  }

  let component;

  if (option.kind === "role") {
    component = new RoleSelectMenuBuilder()
      .setCustomId(`setup_role|${setting}`)
      .setPlaceholder(`בחרו ${option.label}`)
      .setMinValues(1)
      .setMaxValues(1);
  } else {
    component = new ChannelSelectMenuBuilder()
      .setCustomId(`setup_channel|${setting}`)
      .setPlaceholder(`בחרו ${option.label}`)
      .setMinValues(1)
      .setMaxValues(1)
      .setChannelTypes(
        option.kind === "category"
          ? [ChannelType.GuildCategory]
          : [
              ChannelType.GuildText,
              ChannelType.GuildAnnouncement
            ]
      );
  }

  await interaction.update({
    embeds: [
      makeEmbed(
        `⚙️ הגדרת ${option.label}`,
        "בחרו את הפריט המתאים מהרשימה של Discord.",
        interaction.guild
      )
    ],
    components: [
      new ActionRowBuilder().addComponents(component),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("setup_back")
          .setLabel("חזרה להגדרות")
          .setEmoji("↩️")
          .setStyle(ButtonStyle.Secondary)
      )
    ]
  });
}

// ================================================
// 🛡️ מערכת אימות
// ================================================

async function createVerifyPanel(interaction) {
  const embed = makeEmbed(
    "🛡️ אימות חברים",
    [
      "ברוכים הבאים לקהילת פלאפל טייקון!",
      "",
      "לחצו על הכפתור כדי לקבל את תפקיד החבר המאומת.",
      "אם משהו לא עובד, פנו לצוות.",
      "",
      "🟠 בהצלחה ותיהנו בקהילה!"
    ].join("\n"),
    interaction.guild
  );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("verify_member")
      .setLabel("אימות משתמש")
      .setEmoji("🛡️")
      .setStyle(ButtonStyle.Success)
  );

  await interaction.channel.send({
    embeds: [embed],
    components: [row]
  });

  await replyPrivate(
    interaction,
    "✅ פאנל האימות פורסם בחדר הנוכחי."
  );
}

// ================================================
// 🎫 מערכת טיקטים
// ================================================

const ticketTypes = [
  {
    label: "בחינה לצוות",
    value: "staff_application",
    emoji: "🛡️",
    description: "הגשת מועמדות לצוות"
  },
  {
    label: "שאלה",
    value: "question",
    emoji: "❓",
    description: "קבלת עזרה מהצוות"
  },
  {
    label: "דיווח על באג",
    value: "bug",
    emoji: "🐛",
    description: "דיווח על תקלה במשחק"
  },
  {
    label: "דיווח על משתמש",
    value: "report",
    emoji: "🚨",
    description: "דיווח לצוות על משתמש"
  }
];

async function createTicketPanel(interaction) {
  const embed = makeEmbed(
    "🎫 מרכז התמיכה | פלאפל טייקון",
    [
      "ברוכים הבאים למרכז התמיכה הרשמי.",
      "",
      "בחרו את סוג הפנייה מהתפריט.",
      "",
      "🛡️ **בחינה לצוות** — מועמדות להצטרפות",
      "❓ **שאלה** — עזרה ומידע",
      "🐛 **דיווח על באג** — תקלה במשחק",
      "🚨 **דיווח על משתמש** — דיווח לצוות",
      "",
      "🤖 עד שאיש צוות ייקח את הטיקט, עוזר AI ינסה לעזור בשאלות כלליות.",
      "🟠 השירות ניתן על ידי צוות פלאפל טייקון."
    ].join("\n"),
    interaction.guild
  );

  const menu = new StringSelectMenuBuilder()
    .setCustomId("ticket_select")
    .setPlaceholder("🎫 בחרו את סוג הפנייה...")
    .addOptions(ticketTypes);

  await interaction.channel.send({
    embeds: [embed],
    components: [
      new ActionRowBuilder().addComponents(menu)
    ]
  });

  await replyPrivate(
    interaction,
    "✅ פאנל הטיקטים פורסם בחדר הנוכחי."
  );
}

async function createTicket(interaction, type) {
  const guild = interaction.guild;
  const user = interaction.user;
  const config = getConfig(guild.id);

  const existing = Object.values(db.tickets).find(
    ticket =>
      ticket.guildId === guild.id &&
      ticket.userId === user.id &&
      !ticket.closed
  );

  if (existing) {
    const oldChannel = await guild.channels
      .fetch(existing.channelId)
      .catch(() => null);

    if (oldChannel) {
      activeTickets.set(
        `${guild.id}:${user.id}`,
        existing.channelId
      );

      return replyPrivate(
        interaction,
        `❌ כבר יש לך טיקט פתוח: ${oldChannel}`
      );
    }
  }

  const selected = ticketTypes.find(
    item => item.value === type
  );

  if (!selected) {
    return replyPrivate(
      interaction,
      "❌ סוג הפנייה לא תקין."
    );
  }

  const safeName = user.username
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 35) || "member";

  const permissionOverwrites = [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel]
    },
    {
      id: user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles
      ]
    },
    {
      id: client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.AttachFiles
      ]
    }
  ];

  if (config.staffRole) {
    permissionOverwrites.push({
      id: config.staffRole,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles
      ]
    });
  }

  const options = {
    name: `ticket-${type}-${safeName}`.slice(0, 95),
    type: ChannelType.GuildText,
    permissionOverwrites,
    topic: `פונה: ${user.id} | סוג: ${type}`
  };

  if (config.ticketCategory) {
    options.parent = config.ticketCategory;
  }

  const channel = await guild.channels.create(options);

  activeTickets.set(
    `${guild.id}:${user.id}`,
    channel.id
  );

  db.tickets[channel.id] = {
    guildId: guild.id,
    channelId: channel.id,
    userId: user.id,
    type,
    openedAt: Date.now(),
    closed: false,
    claimedBy: null,
    aiHistory: []
  };

  saveData();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("ticket_claim")
      .setLabel("לקיחת טיקט")
      .setEmoji("🛡️")
      .setStyle(ButtonStyle.Primary),

    new ButtonBuilder()
      .setCustomId("ticket_close")
      .setLabel("סגירת טיקט")
      .setEmoji("🔒")
      .setStyle(ButtonStyle.Danger)
  );

  await channel.send({
    content: `${user}`,
    embeds: [
      makeEmbed(
        `🎫 ${selected.label}`,
        [
          `שלום ${user}, הטיקט שלך נפתח בהצלחה.`,
          "",
          `**סוג הפנייה:** ${selected.label}`,
          "📝 כתבו כאן את פרטי הפנייה, כולל מידע רלוונטי.",
          "",
          "🤖 עוזר AI זמין עד שאיש צוות ייקח את הטיקט.",
          "🛡️ ברגע שנציג לוחץ על **לקיחת טיקט**, ה־AI מפסיק להגיב.",
          "🔒 בסיום הטיפול ניתן לסגור את הטיקט."
        ].join("\n"),
        guild
      )
    ],
    components: [row]
  });

  await replyPrivate(
    interaction,
    `✅ הטיקט נפתח בהצלחה: ${channel}`
  );

  await sendLog(
    guild,
    "🎫 טיקט חדש נפתח",
    `משתמש: ${user.tag}\nסוג: ${selected.label}\nחדר: ${channel}`
  );
}

// ================================================
// 🤖 עוזר AI לטיקטים
// ================================================

async function askTicketAI(message, ticket) {
  if (
    !OPENAI_API_KEY ||
    !ticket ||
    ticket.closed ||
    ticket.claimedBy
  ) {
    return;
  }

  if (
    message.author.bot ||
    message.author.id !== ticket.userId
  ) {
    return;
  }

  if (aiBusy.has(message.channel.id)) {
    return;
  }

  const last = aiCooldowns.get(message.channel.id) || 0;

  if (Date.now() - last < 2500) {
    return;
  }

  const text = message.content.trim();

  if (!text || text.length < 2 || text.startsWith("/")) {
    return;
  }

  aiBusy.add(message.channel.id);
  aiCooldowns.set(message.channel.id, Date.now());

  try {
    await message.channel.sendTyping();

    const history = Array.isArray(ticket.aiHistory)
      ? ticket.aiHistory.slice(-8)
      : [];

    history.push({
      role: "user",
      content: text
    });

    const response = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",

        headers: {
          "Authorization": `Bearer ${OPENAI_API_KEY}`,
          "Content-Type": "application/json"
        },

        body: JSON.stringify({
          model: AI_MODEL,

          instructions: [
            "אתה עוזר התמיכה האוטומטי של קהילת דיסקורד פלאפל טייקון - IL.",
            "ענה בעברית, בנימוס, בקצרה ובצורה ברורה.",
            "אינך יודע פרטים פנימיים על המשחק או השרת אלא אם המשתמש סיפק אותם.",
            "אל תמציא נהלים, פקודות, פרסים או מידע.",
            "אם אינך בטוח, בקש מהמשתמש להמתין לנציג צוות.",
            "אל תבקש סיסמאות, טוקנים או פרטים אישיים רגישים.",
            "אם מדובר בדיווח על משתמש, בחינה לצוות או החלטה שרק צוות יכול לקבל, הסבר שנציג צוות יטפל בזה.",
            "ענה רק לשאלת התמיכה. אל תטען שאתה בן אדם או איש צוות."
          ].join(" "),

          input: history,
          max_output_tokens: 300
        })
      }
    );

    if (!response.ok) {
      const errorText = await response.text();

      console.error(
        "OpenAI API error:",
        response.status,
        errorText.slice(0, 500)
      );

      return;
    }

    const data = await response.json();
    const answer = String(data.output_text || "").trim();

    // לא שולחים תשובה אם הצוות לקח או סגר את הטיקט
    if (
      !answer ||
      ticket.claimedBy ||
      ticket.closed ||
      !db.tickets[message.channel.id]
    ) {
      return;
    }

    ticket.aiHistory = [
      ...history,
      {
        role: "assistant",
        content: answer
      }
    ].slice(-10);

    saveData();

    await message.channel.send({
      embeds: [
        makeEmbed(
          "🤖 עוזר התמיכה | AI",
          answer.slice(0, 4000),
          message.guild
        )
      ]
    });

  } catch (error) {
    console.error(
      "שגיאת עוזר AI:",
      error.message
    );
  } finally {
    aiBusy.delete(message.channel.id);
  }
}

// ================================================
// 📑 תמלול טיקט
// ================================================

async function buildTranscript(channel) {
  const messages = [];
  let before;

  for (let page = 0; page < 20; page++) {
    const batch = await channel.messages.fetch({
      limit: 100,
      ...(before ? { before } : {})
    }).catch(() => null);

    if (!batch?.size) break;

    messages.push(...batch.values());
    before = batch.last().id;

    if (batch.size < 100) break;
  }

  messages.sort(
    (a, b) => a.createdTimestamp - b.createdTimestamp
  );

  let transcript = [
    `תמלול טיקט — ${channel.name}`,
    `שרת: ${channel.guild.name}`,
    `נוצר בתאריך: ${new Date().toISOString()}`,
    "=".repeat(60),
    ""
  ].join("\n");

  for (const message of messages) {
    const date = new Date(
      message.createdTimestamp
    ).toLocaleString("he-IL", {
      timeZone: "Asia/Jerusalem"
    });

    transcript +=
      `[${date}] ${message.author.tag} (${message.author.id})\n`;

    if (message.content) {
      transcript += message.content + "\n";
    }

    for (const attachment of message.attachments.values()) {
      transcript += `קובץ מצורף: ${attachment.url}\n`;
    }

    transcript += "\n";
  }

  return Buffer.from(transcript, "utf8");
}

// ================================================
// 🔒 סגירת טיקט
// ================================================

async function closeTicket(interaction) {
  const channel = interaction.channel;
  const ticket = db.tickets[channel.id];

  if (!ticket || ticket.closed) {
    return replyPrivate(
      interaction,
      "❌ הטיקט הזה לא פתוח."
    );
  }

  const owner = ticket.userId === interaction.user.id;

  if (!owner && !isStaff(interaction.member)) {
    return replyPrivate(
      interaction,
      "❌ רק פותח הטיקט או איש צוות מורשה יכולים לסגור אותו."
    );
  }

  await interaction.reply({
    content: "🔒 הטיקט נסגר. מכין תמלול...",
    ephemeral: true
  });

  // עצירת ה-AI מיד עם סגירת הטיקט
  ticket.closed = true;
  ticket.closedAt = Date.now();
  ticket.closedBy = interaction.user.id;

  activeTickets.delete(
    `${interaction.guild.id}:${ticket.userId}`
  );

  saveData();

  const transcript = await buildTranscript(channel);

  await sendLog(
    interaction.guild,
    "📑 טיקט נסגר",
    [
      `פותח הטיקט: <@${ticket.userId}>`,
      `סוג הפנייה: ${ticket.type}`,
      `נסגר על ידי: ${interaction.user}`,
      `משך הטיפול: ${Math.round(
        (Date.now() - ticket.openedAt) / 60000
      )} דקות`,
      "התמלול מצורף."
    ].join("\n"),
    [
      {
        attachment: transcript,
        name: `transcript-${channel.id}.txt`
      }
    ]
  );

  const user = await client.users
    .fetch(ticket.userId)
    .catch(() => null);

  if (user) {
    const row = new ActionRowBuilder();

    for (let score = 1; score <= 5; score++) {
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(
            `rate_${channel.id}_${score}`
          )
          .setLabel(`${score} ⭐`)
          .setStyle(
            score >= 4
              ? ButtonStyle.Success
              : ButtonStyle.Secondary
          )
      );
    }

    await user.send({
      embeds: [
        makeEmbed(
          "⭐ איך היה השירות שקיבלת?",
          "הטיקט שלך נסגר. נשמח אם תדרג את השירות בין 1 ל־5 כוכבים.",
          interaction.guild
        )
      ],
      components: [row]
    }).catch(() => null);
  }

  setTimeout(() => {
    channel.delete("הטיקט נסגר").catch(() => null);
  }, 5000);
}

// ================================================
// ⭐ דירוג שירות
// ================================================

async function rateTicket(
  interaction,
  channelId,
  score
) {
  const ticket = db.tickets[channelId];

  if (!ticket) {
    return replyPrivate(
      interaction,
      "❌ הטיקט לא נמצא."
    );
  }

  if (ticket.userId !== interaction.user.id) {
    return replyPrivate(
      interaction,
      "❌ רק פותח הטיקט יכול לדרג."
    );
  }

  if (!ticket.closed) {
    return replyPrivate(
      interaction,
      "❌ אפשר לדרג רק אחרי סגירת הטיקט."
    );
  }

  if (db.ratings[channelId]) {
    return replyPrivate(
      interaction,
      "כבר דירגת את השירות. תודה! 🟠"
    );
  }

  db.ratings[channelId] = {
    userId: interaction.user.id,
    score,
    ratedAt: Date.now()
  };

  saveData();

  await interaction.update({
    content: `🟠 תודה על הדירוג! ${score}/5 כוכבים.`,
    embeds: [],
    components: []
  });

  const guild = await client.guilds
    .fetch(ticket.guildId)
    .catch(() => null);

  if (!guild) return;

  const config = getConfig(guild.id);

  const target = await fetchTextChannel(
    guild,
    config.ratingChannel || config.logChannel
  );

  if (target) {
    await target.send({
      embeds: [
        makeEmbed(
          "⭐ דירוג שירות חדש",
          [
            `משתמש: <@${interaction.user.id}>`,
            `דירוג: ${"⭐".repeat(score)} (${score}/5)`,
            `מזהה טיקט: ${channelId}`,
            `איש צוות: ${
              ticket.claimedBy
                ? `<@${ticket.claimedBy}>`
                : "לא נלקח על ידי צוות"
            }`
          ].join("\n"),
          guild
        )
      ]
    });
  }
}

// ================================================
// 🎉 הגרלות
// ================================================

async function createGiveaway(interaction) {
  const prize = interaction.options.getString("prize");
  const minutes = interaction.options.getInteger("minutes");
  const winnerCount = interaction.options.getInteger("winners");

  const endsAt = Date.now() + minutes * 60000;

  const embed = makeEmbed(
    "🎉 הגרלה חדשה!",
    [
      `🎁 **הפרס:** ${prize}`,
      `👤 נוצרה על ידי: ${interaction.user}`,
      `⏰ מסתיימת: <t:${Math.floor(endsAt / 1000)}:R>`,
      "👥 משתתפים: 0",
      "",
      "לחצו על הכפתור כדי להשתתף!"
    ].join("\n"),
    interaction.guild
  );

  const message = await interaction.channel.send({
    embeds: [embed],
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("giveaway_join")
          .setLabel("השתתפות בהגרלה")
          .setEmoji("🎉")
          .setStyle(ButtonStyle.Success)
      )
    ]
  });

  db.giveaways[message.id] = {
    guildId: interaction.guild.id,
    channelId: interaction.channel.id,
    prize,
    endsAt,
    winnerCount,
    participants: [],
    ended: false
  };

  saveData();
  scheduleGiveaway(message.id);

  await replyPrivate(
    interaction,
    "🎉 ההגרלה נוצרה בהצלחה!"
  );
}

function scheduleGiveaway(messageId) {
  const giveaway = db.giveaways[messageId];

  if (!giveaway || giveaway.ended) return;

  if (runningTimers.has(messageId)) {
    clearTimeout(runningTimers.get(messageId));
  }

  const remaining = Math.max(
    0,
    giveaway.endsAt - Date.now()
  );

  runningTimers.set(
    messageId,
    setTimeout(
      () => endGiveaway(messageId),
      remaining
    )
  );
}

async function endGiveaway(messageId) {
  const giveaway = db.giveaways[messageId];

  if (!giveaway || giveaway.ended) return;

  giveaway.ended = true;
  saveData();

  runningTimers.delete(messageId);

  const guild = await client.guilds
    .fetch(giveaway.guildId)
    .catch(() => null);

  if (!guild) return;

  const channel = await guild.channels
    .fetch(giveaway.channelId)
    .catch(() => null);

  if (!channel?.isTextBased()) return;

  const participants = [...giveaway.participants];

  for (let i = participants.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    [
      participants[i],
      participants[j]
    ] = [
      participants[j],
      participants[i]
    ];
  }

  const winners = participants.slice(
    0,
    giveaway.winnerCount
  );

  const result = winners.length
    ? winners.map(id => `<@${id}>`).join(", ")
    : "לא היו משתתפים בהגרלה.";

  const message = await channel.messages
    .fetch(messageId)
    .catch(() => null);

  if (message) {
    await message.edit({
      embeds: [
        makeEmbed(
          "🏆 ההגרלה הסתיימה!",
          [
            `🎁 פרס: ${giveaway.prize}`,
            `👥 משתתפים: ${participants.length}`,
            `🏆 זוכים: ${result}`
          ].join("\n"),
          guild
        )
      ],
      components: []
    }).catch(() => null);
  }

  await channel.send({
    embeds: [
      makeEmbed(
        "🎉 תוצאות ההגרלה",
        `🏆 זוכים: ${result}\n🎁 פרס: ${giveaway.prize}`,
        guild
      )
    ]
  }).catch(() => null);
}

// ================================================
// 🎁 דרופים
// ================================================

async function createDrop(interaction) {
  const prize = interaction.options.getString("prize");

  const message = await interaction.channel.send({
    embeds: [
      makeEmbed(
        "🎁 דרופ חדש!",
        `🏆 **הפרס:** ${prize}\n\nהראשון שלוחץ על הכפתור וזוכה — זוכה בפרס!`,
        interaction.guild
      )
    ],

    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("drop_claim")
          .setLabel("מימוש הדרופ")
          .setEmoji("🎁")
          .setStyle(ButtonStyle.Success)
      )
    ]
  });

  db.drops[message.id] = {
    guildId: interaction.guild.id,
    prize,
    claimedBy: null,
    channelId: interaction.channel.id
  };

  saveData();

  await replyPrivate(
    interaction,
    "🎁 הדרופ פורסם!"
  );
}

// ================================================
// 🔒 אנטי־ספאם + טיפול בהודעות AI
// ================================================

client.on("messageCreate", async message => {
  if (!message.guild || message.author.bot) return;

  const ticket = db.tickets[message.channel.id];

  if (ticket && !ticket.closed && !ticket.claimedBy) {
    void askTicketAI(message, ticket);
  }

  const now = Date.now();
  const key = `${message.guild.id}:${message.author.id}`;

  const recent = (
    spamMessages.get(key) || []
  ).filter(timestamp => now - timestamp < 7000);

  recent.push(now);
  spamMessages.set(key, recent);

  if (recent.length >= 7) {
    spamMessages.set(key, []);

    try {
      const member = message.member;

      if (
        member &&
        !isStaff(member) &&
        member.moderatable
      ) {
        await member.timeout(
          60000,
          "זוהתה הצפת הודעות"
        );

        await sendSecurityLog(
          message.guild,
          "🚨 אנטי־ספאם",
          `${message.author.tag} הושתק לדקה עקב הצפת הודעות.`
        );
      }
    } catch (error) {
      console.error(
        "אנטי־ספאם:",
        error.message
      );
    }
  }
});

// ================================================
// 🛡️ התראות אנטי־ניוק
// ================================================

async function monitorDestructiveAction(
  guild,
  action,
  targetName
) {
  const key = `${guild.id}:${action}`;

  const recent = (
    destructiveActions.get(key) || []
  ).filter(timestamp => Date.now() - timestamp < 10000);

  recent.push(Date.now());
  destructiveActions.set(key, recent);

  if (recent.length >= 3) {
    await sendSecurityLog(
      guild,
      "🚨 התראת אבטחה — פעילות חריגה",
      [
        `פעולה: ${action}`,
        `פריט אחרון: ${targetName}`,
        `מספר פעולות בעשר שניות: ${recent.length}`,
        "בדקו את יומן הביקורת של השרת."
      ].join("\n")
    );

    destructiveActions.set(key, []);
  }
}

client.on("channelDelete", channel => {
  if (channel.guild) {
    void monitorDestructiveAction(
      channel.guild,
      "מחיקת חדר",
      channel.name
    );
  }
});

client.on("roleDelete", role => {
  void monitorDestructiveAction(
    role.guild,
    "מחיקת תפקיד",
    role.name
  );
});

// ================================================
// ⚙️ טיפול בפקודות ובאינטראקציות
// ================================================

client.on("interactionCreate", async interaction => {
  try {

    // פקודות Slash
    if (interaction.isChatInputCommand()) {
      const { commandName } = interaction;

      if (commandName === "setup") {
        return showSetupMenu(interaction);
      }

      if (commandName === "panel-tickets") {
        return createTicketPanel(interaction);
      }

      if (commandName === "panel-verification") {
        return createVerifyPanel(interaction);
      }

      if (commandName === "say") {
        const channel = interaction.options.getChannel("channel");
        const message = interaction.options.getString("message");

        if (!channel.isTextBased()) {
          return replyPrivate(
            interaction,
            "❌ יש לבחור חדר טקסט."
          );
        }

        await channel.send({
          content: message,
          allowedMentions: {
            parse: []
          }
        });

        return replyPrivate(
          interaction,
          "✅ ההודעה נשלחה!"
        );
      }

      if (commandName === "embed") {
        const channel = interaction.options.getChannel("channel");

        if (!channel.isTextBased()) {
          return replyPrivate(
            interaction,
            "❌ יש לבחור חדר טקסט."
          );
        }

        await channel.send({
          embeds: [
            makeEmbed(
              interaction.options.getString("title"),
              interaction.options.getString("message"),
              interaction.guild
            )
          ],
          allowedMentions: {
            parse: []
          }
        });

        return replyPrivate(
          interaction,
          "✅ ההודעה המעוצבת נשלחה!"
        );
      }

      if (commandName === "giveaway") {
        return createGiveaway(interaction);
      }

      if (commandName === "drop") {
        return createDrop(interaction);
      }

      if (commandName === "ticket-stats") {
        const scores = Object.values(db.ratings);

        const average = scores.length
          ? (
              scores.reduce(
                (sum, item) => sum + item.score,
                0
              ) / scores.length
            ).toFixed(2)
          : "אין עדיין דירוגים";

        return interaction.reply({
          embeds: [
            makeEmbed(
              "⭐ נתוני שירות",
              [
                `מספר דירוגים: **${scores.length}**`,
                `ממוצע כוכבים: **${average}**`
              ].join("\n"),
              interaction.guild
            )
          ],
          ephemeral: true
        });
      }
    }

    // תפריטי בחירה
    if (interaction.isStringSelectMenu()) {
      if (interaction.customId === "setup_choose_setting") {
        return showSetupPicker(
          interaction,
          interaction.values[0]
        );
      }

      if (interaction.customId === "ticket_select") {
        return createTicket(
          interaction,
          interaction.values[0]
        );
      }
    }

    // בחירת חדר מתוך Discord
    if (
      interaction.isChannelSelectMenu() &&
      interaction.customId.startsWith("setup_channel|")
    ) {
      const setting = interaction.customId.split("|")[1];
      const selectedId = interaction.values[0];
      const config = getConfig(interaction.guild.id);

      config[setting] = selectedId;
      saveData();

      await interaction.update({
        embeds: [
          makeEmbed(
            "✅ ההגדרה נשמרה",
            `${configOptions.find(item => item.value === setting)?.label || setting} עודכן ל־<#${selectedId}>.`,
            interaction.guild
          )
        ],
        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId("setup_back")
              .setLabel("חזרה להגדרות")
              .setEmoji("↩️")
              .setStyle(ButtonStyle.Secondary)
          )
        ]
      });

      return;
    }

    // בחירת תפקיד מתוך Discord
    if (
      interaction.isRoleSelectMenu() &&
      interaction.customId.startsWith("setup_role|")
    ) {
      const setting = interaction.customId.split("|")[1];
      const selectedId = interaction.values[0];

      getConfig(interaction.guild.id)[setting] = selectedId;
      saveData();

      await interaction.update({
        embeds: [
          makeEmbed(
            "✅ ההגדרה נשמרה",
            `${configOptions.find(item => item.value === setting)?.label || setting} עודכן ל־<@&${selectedId}>.`,
            interaction.guild
          )
        ],
        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId("setup_back")
              .setLabel("חזרה להגדרות")
              .setEmoji("↩️")
              .setStyle(ButtonStyle.Secondary)
          )
        ]
      });

      return;
    }

    if (!interaction.isButton()) return;

    const id = interaction.customId;

    if (id === "setup_back") {
      return showSetupMenu(interaction, true);
    }

    // אימות
    if (id === "verify_member") {
      const config = getConfig(interaction.guild.id);

      if (!config.memberRole) {
        return replyPrivate(
          interaction,
          "❌ קודם הגדירו תפקיד אימות דרך /setup."
        );
      }

      const role = await interaction.guild.roles
        .fetch(config.memberRole)
        .catch(() => null);

      if (!role) {
        return replyPrivate(
          interaction,
          "❌ תפקיד האימות לא נמצא."
        );
      }

      const member = interaction.member;

      if (member.roles.cache.has(role.id)) {
        return replyPrivate(
          interaction,
          "✅ אתם כבר מאומתים!"
        );
      }

      if (!role.editable) {
        return replyPrivate(
          interaction,
          "❌ הבוט לא יכול להעניק את התפקיד. העלו את תפקיד הבוט מעל תפקיד האימות."
        );
      }

      await member.roles.add(role);

      db.verified[member.id] = Date.now();
      saveData();

      await sendLog(
        interaction.guild,
        "🛡️ אימות משתמש",
        `${member.user.tag} השלים אימות.`
      );

      return replyPrivate(
        interaction,
        "✅ האימות הושלם! ברוכים הבאים לקהילה 🟠"
      );
    }

    // סגירת טיקט
    if (id === "ticket_close") {
      return closeTicket(interaction);
    }

    // לקיחת טיקט על ידי צוות
    if (id === "ticket_claim") {
      const ticket = db.tickets[interaction.channel.id];

      if (!ticket || ticket.closed) {
        return replyPrivate(
          interaction,
          "❌ הטיקט לא פתוח."
        );
      }

      if (!isStaff(interaction.member)) {
        return replyPrivate(
          interaction,
          "❌ רק צוות מורשה יכול לקחת טיקט."
        );
      }

      if (ticket.claimedBy) {
        return replyPrivate(
          interaction,
          `הטיקט כבר בטיפול של <@${ticket.claimedBy}>.`
        );
      }

      // ה-AI מפסיק לענות מרגע זה
      ticket.claimedBy = interaction.user.id;
      saveData();

      await interaction.channel.send({
        embeds: [
          makeEmbed(
            "🛡️ הטיקט נלקח לטיפול",
            `איש הצוות ${interaction.user} מטפל כעת בפנייה.\n🤖 עוזר ה־AI הפסיק להגיב בטיקט זה.`,
            interaction.guild
          )
        ]
      });

      return replyPrivate(
        interaction,
        "✅ הטיקט הועבר לטיפולך."
      );
    }

    // השתתפות בהגרלה
    if (id === "giveaway_join") {
      const giveaway = db.giveaways[interaction.message.id];

      if (!giveaway || giveaway.ended) {
        return replyPrivate(
          interaction,
          "❌ ההגרלה הסתיימה."
        );
      }

      if (giveaway.participants.includes(interaction.user.id)) {
        return replyPrivate(
          interaction,
          "כבר נרשמת להגרלה! 🎉"
        );
      }

      giveaway.participants.push(interaction.user.id);
      saveData();

      return replyPrivate(
        interaction,
        "🎉 נרשמת בהצלחה להגרלה!"
      );
    }

    // מימוש דרופ
    if (id === "drop_claim") {
      const drop = db.drops[interaction.message.id];

      if (!drop) {
        return replyPrivate(
          interaction,
          "❌ הדרופ לא נמצא."
        );
      }

      if (drop.claimedBy) {
        return replyPrivate(
          interaction,
          "❌ מישהו כבר זכה בדרופ הזה."
        );
      }

      drop.claimedBy = interaction.user.id;
      saveData();

      await interaction.message.edit({
        embeds: [
          makeEmbed(
            "🏆 הדרופ מומש!",
            `🎁 פרס: ${drop.prize}\n🥳 הזוכה: ${interaction.user}`,
            interaction.guild
          )
        ],
        components: []
      });

      await sendLog(
        interaction.guild,
        "🎁 דרופ מומש",
        `${interaction.user.tag} זכה בדרופ: ${drop.prize}`
      );

      return replyPrivate(
        interaction,
        "🏆 זכית בדרופ! פנה לצוות לקבלת הפרס."
      );
    }

    // דירוג שירות
    if (id.startsWith("rate_")) {
      const [, channelId, scoreText] = id.split("_");
      const score = Number(scoreText);

      if (
        !Number.isInteger(score) ||
        score < 1 ||
        score > 5
      ) {
        return replyPrivate(
          interaction,
          "❌ דירוג לא תקין."
        );
      }

      return rateTicket(
        interaction,
        channelId,
        score
      );
    }

  } catch (error) {
    console.error(
      "שגיאה באינטראקציה:",
      error
    );

    if (interaction.isRepliable()) {
      await replyPrivate(
        interaction,
        "❌ אירעה שגיאה. בדקו את הגדרות הבוט ונסו שוב."
      ).catch(() => null);
    }
  }
});

// ================================================
// ❌ טיפול בשגיאות
// ================================================

client.on("error", error => {
  console.error("שגיאת Discord:", error);
});

process.on("unhandledRejection", error => {
  console.error("שגיאה לא מטופלת:", error);
});

// ================================================
// 🔌 התחברות
// ================================================

client.login(TOKEN);
