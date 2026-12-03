# 《Office Break》Poki 版英、法、西语语境审核

## 上线判断

| 语言 | 当前状态 | 建议 |
|---|---|---|
| 英语 | 办公室喜剧成立。Slack off、Clock in、Clocked out! 都是自然的表达。 | 保留办公室题材。优先改同事事件、桌面操作提示和续玩按钮。 |
| 法语 | 全程用 tu 对玩家说话，语气适合轻松小游戏。老板的 « Dans mon bureau. Tout de suite. » 简短有戏，可以保留。 | 修正会误导玩法的句子，再处理英文字样、代词指向和结算统计。 |
| 西班牙语 | 当前 Poki 语言表只注册 en、fr，没有西语原稿可审。西语浏览器会继续匹配其他偏好语言，均未命中时显示英语。 | 若首发只做英法，语言清单写 English / Français。若准备支持西语，可用下文样句定调，补齐整条游玩流程后再标注支持。 |

**题材本身适合保留。** 老板经过时把手机藏起来，是看画面就能理解的动作。真正需要本地化的是三种人为什么会打断休息：老板要找你谈话，人事从背后发现了手机，同事以为你有空，顺手把文件塞给你。尤其是第三种，玩家应该在失败时笑出来，也知道下次怎么躲。

## 优先修改：会改变玩家理解或选择的文案

| 位置与现文 | 玩家可能怎样理解 | 建议英文 | 建议法文 |
|---|---|---|---|
| 周三介绍 intro.3、教学 tut.3.wait。EN “Caught!”、“No phone while he’s looking.”；FR « Pris ! »、« Pas de téléphone quand il regarde. » | 好像同事是来抓违纪的，而且一看到手机就输。当前逻辑在直视阶段结束时调用判定。建议介绍讲动机，教学讲时机。 | 介绍：Your coworker needs a hand. Look busy or you’ll get the job! 教学：Put your phone away before he looks away. | 介绍：Ton collègue cherche un coup de main. Si tu as l’air libre, le dossier est pour toi ! 教学：Range ton téléphone avant qu’il détourne les yeux. |
| 同事失败 caught.juan / caught.juan.why。EN “You’re free? Great, help me!”；FR « Super, aide-moi ! »、« mis à contribution » | 直接下命令显得强势；法语原因又像公文。递文件的画面已经交代了对象，一句客气话更有喜感。 | 台词：Got a minute? I could use a hand! 原因：You looked free, so he handed you the paperwork. | 台词：Tu as une minute ? Tu peux me donner un coup de main ? 原因：Tu avais l’air libre. Il t’a confié ses dossiers. |
| 首页帮助 menu.help。EN “On your phone, you can’t see who’s coming.”；FR « Sur ton téléphone, tu ne vois pas qui arrive. » | 在跨手机与电脑的网页游戏里，开头像是在解释玩家真机的屏幕限制。先说明角色在干什么，同时带出得分机制。 | Use your phone to score. Look up to see who’s coming. Scoring pauses while you look. | Utilise ton téléphone pour marquer des points. Lève les yeux pour voir qui arrive. Pendant ce temps, le score reste en pause. |
| 桌面侧栏 keys.toggle / keys.use。EN “Hide / take phone”；FR « Ranger / sortir »、« Utiliser » | 英文 take phone 像拿走别人的手机；法语两项都省略宾语。对第一次用键盘玩的人，空格和 ↓ 的区别不明确。 | Space：Put phone away / Take it out；↓：Use phone | Espace：Ranger / sortir le téléphone；↓：Utiliser le téléphone |
| 失败页 caught.revive。EN “One more chance”；FR « Encore une chance » | Poki 版在按钮上画了电影图标，仅凭图标难以预期点击会请求激励广告。让按钮自己说明交换条件。 | Watch ad to continue | Voir une pub pour continuer |
| 停电介绍 intro.5 / intro.n。EN “from 0:20”；FR « dès 0:20 » | 游戏同时显示下班时间，0:20 到底是办公室时钟还是开局计时不够清楚。 | 20 seconds into your shift, the lights go out for {n} seconds. | Après 20 secondes de jeu, le courant se coupe pendant {n} secondes. |

停电固定关的 {n} 填 45，动态关沿用已有参数。按钮里的斜线表示切换动作；续玩按钮当前会在最后一个单词前强制换行，换词后需看实际两行排版。

## 第二优先：更像当地玩家会说的话

| 文案键 | 原文及问题 | 建议 |
|---|---|---|
| title / hud.off | Office Break 像正常休息，是温和可用的品牌名，但单看标题看不出躲老板。Home at 18:00 则说成六点已经到家。 | 保留标题，在游戏介绍第一句补 “Sneak in some phone time without getting caught.” HUD 用 “Clock out at 6 PM”；法语用 « Fin de journée à 18 h »。 |
| act.*.desc / intro.6 | Fast / Slower / Fastest 没说什么快；法语 « les jeux … les plus longs à ranger » 像在收拾桌游。 | 游戏活动写 “Score fastest · Slow to hide” / « Gain de points maximal · Téléphone lent à ranger »。周六法语用 « Les jeux rapportent le plus de points, mais tu mets plus de temps à cacher ton téléphone. » |
| intro.6 | « Samedi : tout le monde est là, panne comprise. » 把停电算作到场的人，读起来别扭。 | EN “Saturday shift. The whole crew is in, and the power’s acting up again.”；FR « Service du samedi ! Toute l’équipe est là, et le courant va encore sauter. »。把周六交代成这间办公室的特殊班次即可。 |
| toast.tut.juan / cues.juan | “He rests for a while now” 像同事要休息；« Sans prévenir, regarde » 又省掉了最重要的方向。 | EN “He’s back at work. Check on him again later.”；FR « Il se remet au travail. Garde un œil sur lui. »。法语侧栏短句用 « Regarde à droite »。 |
| caught.hr.why / intro.4 | « par-derrière » 修饰“看到手机”不够自然；单独用 HR / RH 指一个人，对不熟办公室的玩家略突兀。 | 首次介绍用 “Someone from HR slips in behind you.” / « Une collègue des RH entre derrière toi. »。法语失败原因用 « Elle a vu ton écran en passant derrière toi. »；小地图仍可用 HR / RH。 |
| menu.new / settings.reset | 法语菜单残留 New；« Effacer la partie » 像只删本局，确认框实际说清空全部进度。 | « Nouveau »；« Effacer la progression »。 |
| res.stats | « Moins une : {n} » 单独作为统计名难懂，« Félicitations » 也看不出来自保洁员。 | « Alertes évitées : {n} · Compliments du ménage : {m} »。英文可压成 “Close calls: {n} · Cleaner’s compliments: {m}”。 |
| fresh.swipe / fresh.tap | « Fini · Glisse »、« Fini · Touche » 缺少方向或目标。 | « Suite : glisse vers le haut »；« Touche pour tourner la page »。 |
| menu.help / tut.* | 桌面玩家会看到 Hold / slide / let go 或 Maintiens / glisse / relâche，容易只学会鼠标拖动。 | 保留触屏教学原有手势。桌面提示可另写 “Hold the right arrow to look right.”；法语 « Maintiens la flèche droite pour regarder à droite. »。上线前分别用鼠标、键盘走一次周三教学。 |

## 西语定调样例（待建语言包）

采用通用西语和 tú。围绕 esconder el teléfono（藏手机）、volver al trabajo（回去工作）、echar una mano（搭把手）写，可以绕开“摸鱼”“卷王”的逐字翻译，也不必指定国家、货币或劳动制度。

| 场景 | 西语建议 |
|---|---|
| 游戏简介 | Usa el teléfono a escondidas y vuelve al trabajo antes de que te descubran. |
| 回去工作 / 拿出手机 / 向右看 | Volver al trabajo / Sacar el teléfono / Mirar a la derecha |
| 同事侧目 / 直视 | Te mira de reojo… / ¡Te está mirando! |
| 判定提示 | Guarda el teléfono antes de que aparte la mirada. |
| 递文件 / 失败原因 | ¿Tienes un minuto? ¿Me echas una mano? / Parecía que tenías tiempo, así que te dejó el papeleo. |
| 老板台词 / 人事台词 | A mi despacho. Ahora. / ¿Tienes un minuto para hablar? |
| 看广告续玩 / 重试 | Ver un anuncio para continuar / Volver a intentar |

## 核查范围

以项目当前 Poki 构建配置和源文案为准，核读 src/text/en.js、fr.js、tables.poki.js、index.js，并对照 src/logic/game.js、src/ui/render.js、src/platform.js 与 tools/build-platform.mjs。Poki 关闭月薪与复制战绩入口，所以词表里的人民币金额不列入当前上线问题。审核是静态文案审核；实际画布上的字号、截断、图片内文字和广告加载流程尚未实机验收。本文意见针对语言与玩法理解，不代表 Poki 平台审核结论。
