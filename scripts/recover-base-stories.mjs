#!/usr/bin/env node
/**
 * Rebuild content/base-recovered.json for the 9 v17 stories whose full chapter
 * text is not inside Ziye-v17-Instant.json examples.
 *
 * Sources are the original Ziye chat artifacts saved under content/sources/.
 * Instant examples already contain wear, suitcase, and gallery.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "content/sources");

function read(name) {
  return fs.readFileSync(path.join(src, name), "utf8");
}

function unescapeBashJson(text) {
  const start = text.indexOf("[[");
  const end = text.lastIndexOf("]]");
  const raw = text.slice(start, end + 2).replace(/\\"/g, '"');
  return JSON.parse(raw);
}

function heredocLines(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("bash ") && line !== "EOF\"" && !line.startsWith("EOF"));
}

function parseCat() {
  const text = read("cat-story.js.txt").replaceAll(`['"'`, "['");
  const chapters = [];
  const blocks = text.split(/\n\{\n/).slice(1);
  for (const block of blocks) {
    const title = block.match(/title:'([^']+)'/)?.[1];
    const name = block.match(/name:'([^']+)'/)?.[1]?.replace(/"!'/g, "!");
    const theme = block.match(/theme:'([^']+)'/)?.[1];
    const py = block.match(/py:'([^']+)'/)?.[1]?.replace(/"!'/g, "!").replace(/["']/g, "");
    const focus = (block.match(/focus:'([^']+)'/)?.[1] || "").split(/\s+/).filter(Boolean);
    const noteMatch = block.match(/note:\['([^']*)','([^']*)','([^']*)','([^']*)'\]/);
    const story = block.match(/story:"'`([\s\S]*?)`,/)?.[1] || "";
    const lines = story
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [zhRaw, vi] = line.split("|");
        return { zh: zhRaw.replace(/\s+/g, ""), vi: (vi || "").trim() };
      });
    const questions = [];
    const qre = /\['((?:\\'|[^'])*)','([^']*)','([^']*)',(\d+),(\d+),'([^']*)'\]/g;
    let m;
    while ((m = qre.exec(block))) {
      questions.push({
        vi: m[1].replace(/^["']+/, ""),
        zh: m[2],
        options: m[3],
        answer: Number(m[4]),
        evidence: Number(m[5]),
        whyVi: m[6],
      });
    }
    chapters.push({
      title,
      name: name?.replace(/"$/, "") || name,
      theme,
      py,
      focus,
      note: noteMatch ? [noteMatch[1], noteMatch[2], noteMatch[3], noteMatch[4]] : ["", "", "", ""],
      lines,
      questions,
    });
  }
  return chapters;
}

function parseEnglishChapters(file) {
  const text = read(file).replace(/\\"/g, '"').replace(/\\n/g, "\n");
  const chapters = [];
  const re = /chapter\("""([\s\S]*?)"""\)/g;
  let m;
  while ((m = re.exec(text))) {
    const rows = m[1].split("\n").map((s) => s.trim()).filter(Boolean);
    const [name, theme, pattern, tip, example] = rows[0].split("|");
    const body = rows.slice(1);
    const lineEnd = body.findIndex((row) => row.includes("?") && !row.includes("|") && row === body[body.findIndex((x) => x.endsWith("?"))]);
    // Lines are the rows before the first quiz prompt. Quiz prompts are questions;
    // story lines may also end with ?. Use the known structure: after header, lines
    // continue until a row that is a question AND the following row is an explanation
    // that does not look like a story sentence... Safer: split by counting.
    chapters.push({ name, theme, pattern, tip, example, rows: body });
  }
  return chapters;
}

const CAT_EN = [
  ["Hello!", "My name is Xiaoyue.", "I’m in elementary school.", "I love cats, but we don’t have one at home.", "Today is Sunday.", "At seven in the morning, Mom and I have breakfast at home.", "It’s raining outside.", "I hear a cat meowing.", "I go to take a look.", "A kitten is sitting under one of our chairs.", "It’s tiny and very pretty, too.", "“Hello, little kitten!", "What’s your name?”", "It looks at me and meows once.", "I give it a little water.", "It drinks the water and falls asleep on the chair.", "I ask Mom, “Whose cat is this?”", "Mom says, “I don’t know.”", "“It came to our house at seven. Let’s call it Xiaoqi!”", "I call out, “Xiaoqi!”", "The kitten looks at me.", "It’s eight o’clock.", "Xiaoqi isn’t on the chair anymore.", "Where did it go?"],
  ["I look for Xiaoqi around the house.", "There’s no cat under the table or under the chair.", "Mom says, “Why don’t you check the bookstore?”", "There’s a little bookstore in front of our house.", "I love going there to read.", "It’s stopped raining.", "I go to the bookstore to look for Xiaoqi.", "My classmate Xiaoyu is reading in the bookstore.", "“Xiaoyu, have you seen my cat?”", "“You have a cat now?", "What’s its name?”", "“Xiaoqi!”", "There’s a big table in the bookstore.", "There are lots of books on it.", "I hear a kitten meowing.", "“Xiaoqi, where are you?”", "I spot Xiaoqi!", "It’s watching us from under the table.", "Xiaoyu says, “I know this cat!", "Its name is Xiaoba. It’s my friend.", "It comes here at eight every morning.”", "I call out “Xiaoqi” and it comes over.", "Xiaoyu calls out “Xiaoba” and it comes over, too!"],
  ["At five in the afternoon, Xiaoyu and I sit outside the bookstore.", "The kitten sits between us.", "I say, “One cat, two names!”", "Xiaoyu says, “I wonder which name it likes.”", "Just then, we hear someone say,", "“Xiaojiu, come home for dinner!”", "The kitten looks delighted.", "It runs over to that person.", "It’s our teacher!", "“Hello!", "Is this your cat?”", "“Yes, its name is Xiaojiu.”", "I ask, “Does it go home at nine?”", "“No.", "It came to my house on September 9 last year.", "Now it’s part of my family.”", "“Xiaoqi, Xiaoba, Xiaojiu!”", "Xiaoyu and I both laugh.", "One little kitten has three names.", "It also has two new friends.", "“Will you come to my house at seven tomorrow?”", "The kitten says, “Meow!”", "“Okay, see you tomorrow!”"],
];

const CAT_EN_META = [
  { name: "Hello, Kitten!", theme: "Greetings and introductions", tipEn: "Use 我叫 followed by your name to introduce yourself.", exampleEn: "What’s your name?" },
  { name: "Is Your Name Xiaoba?", theme: "Places and questions", tipEn: "Put 在哪里 or 在哪儿 after the person or thing you are looking for.", exampleEn: "Where is Xiaoqi?" },
  { name: "Three Names", theme: "Numbers and dates", tipEn: "In Chinese, the month comes before the day.", exampleEn: "What’s today’s date?" },
];

const CAT_Q_EN = [
  [
    ["What is the girl’s name?", "She introduces herself with 我叫小月.", "Xiaoyue|Xiaoyu|Xiaoqi"],
    ["What day is it today?", "星期天 means Sunday.", "Monday|Sunday|Wednesday"],
    ["Where is the kitten when Xiaoyue first sees it?", "下 means under.", "On the table|In the bookstore|Under the chair"],
    ["What does Xiaoyue give the kitten to drink?", "水 means water.", "Water|Tea|Milk"],
    ["Why does she call it Xiaoqi?", "七 means seven. The kitten arrived at seven.", "The kitten is seven|It arrived at seven|There are seven chairs"],
  ],
  [
    ["Who suggests checking the bookstore?", "妈妈说 means Mom says.", "Xiaoyu|Mom|The teacher"],
    ["Where is the bookstore?", "前边 means in front of.", "In the school|In the bookstore|In front of Xiaoyue’s house"],
    ["What is Xiaoyu doing?", "看书 means to read.", "Reading|Drinking water|Eating breakfast"],
    ["Why does Xiaoyu call the cat Xiaoba?", "每天早上八点 means eight every morning.", "It has eight books|It comes at eight|It is the eighth day"],
    ["What happens when the two names are called?", "也 means also.", "Only for Xiaoqi|Never|It comes for both names"],
  ],
  [
    ["When do the girls sit outside the bookstore?", "下午五点 means five in the afternoon.", "7 a.m.|5 p.m.|9 p.m."],
    ["Who calls the kitten home for dinner?", "老师 means teacher.", "Mom|Xiaoyu|The teacher"],
    ["What does the teacher call the kitten?", "小九 means Little Nine.", "Xiaojiu|Xiaoqi|Xiaoba"],
    ["When did the kitten come to the teacher’s home?", "九月九日 is September 9.", "July 9|September 9|September 7"],
    ["Who are the kitten’s two new friends?", "The two girls both play with the kitten.", "The teacher and Mom|Xiaoyue and Mom|Xiaoyue and Xiaoyu"],
  ],
];

function outsideStory() {
  const chapters = [
    {
      title: "十二点了",
      name: "Đã 12 giờ rồi",
      enName: "It’s Midnight",
      theme: "Thời gian và đồ vật",
      enTheme: "Time and everyday objects",
      py: "Shí'èr diǎn le",
      pattern: "别 + động từ",
      tip: "Dùng 别 trước động từ để bảo ai đừng làm gì.",
      tipEn: "Use 别 before a verb to tell someone not to do something.",
      example: "别开门。",
      exampleVi: "Đừng mở cửa.",
      exampleEn: "Don’t open the door.",
      focus: ["小紫", "黑", "小黑", "只", "左", "前脚", "白", "最", "书包", "十月", "苹果", "晚上", "电话", "响", "喂", "别", "开", "她", "敲"],
      lines: [
        { zh: "我叫小紫。", vi: "Mình tên là Tiểu Tử.", en: "My name is Xiaozi." },
        { zh: "我有一只黑猫，它叫小黑。", vi: "Mình có một chú mèo đen tên Tiểu Hắc.", en: "I have a black cat named Xiaohei." },
        { zh: "只有它的左前脚是白的。", vi: "Chỉ có chân trước bên trái của nó là màu trắng.", en: "Only its front left paw is white." },
        { zh: "它最喜欢在我的书包里睡觉。", vi: "Nó thích ngủ nhất trong cặp sách của mình.", en: "Its favorite place to sleep is in my schoolbag." },
        { zh: "今天是十月三日。", vi: "Hôm nay là ngày 3 tháng 10.", en: "Today is October 3." },
        { zh: "下午，我在门外吃了两个苹果。", vi: "Buổi chiều, mình ăn hai quả táo ngoài cửa.", en: "This afternoon, I ate two apples outside the door." },
        { zh: "晚上，我在房间里看书。", vi: "Buổi tối, mình đọc sách trong phòng.", en: "In the evening, I’m in my room reading." },
        { zh: "小黑在我旁边睡觉。", vi: "Tiểu Hắc ngủ bên cạnh mình.", en: "Xiaohei is asleep beside me." },
        { zh: "十二点了。", vi: "Mười hai giờ rồi.", en: "It’s midnight." },
        { zh: "桌子上的红色电话响了。", vi: "Chiếc điện thoại đỏ trên bàn reo lên.", en: "The red phone on the table rings." },
        { zh: "我拿起电话：“喂？”", vi: "Mình nhấc máy: “A lô?”", en: "I pick up the phone. “Hello?”" },
        { zh: "一个女孩说：“小紫，别开门。”", vi: "Một cô bé nói: “Tiểu Tử, đừng mở cửa.”", en: "A girl says, “Xiaozi, don’t open the door.”" },
        { zh: "我问：“你是谁？”", vi: "Mình hỏi: “Bạn là ai?”", en: "I ask, “Who are you?”" },
        { zh: "她说：“我是你。”", vi: "Cô ấy nói: “Tôi là bạn.”", en: "She says, “I’m you.”" },
        { zh: "就在这时，有人敲门。", vi: "Ngay lúc đó, có người gõ cửa.", en: "Just then, someone knocks on the door." },
      ],
      questions: [
        q("Cô bé kể chuyện tên gì?", "女孩叫什么名字？", "小月|小紫|小黑", 1, 0, "Người kể chuyện tự giới thiệu là 小紫.", "What’s the girl’s name?", "The narrator introduces herself as 小紫.", "Xiaoyue|Xiaozi|Xiaohei"),
        q("Chân nào của mèo màu trắng?", "小黑的哪只脚是白的？", "右前脚|左前脚|后脚", 1, 2, "左 là bên trái, 前脚 là chân trước.", "Which paw is white?", "左 means left and 前脚 means front paw.", "Right front paw|Left front paw|Back paw"),
        q("Tiểu Hắc thích ngủ ở đâu nhất?", "小黑最喜欢在哪里睡觉？", "桌子上|书包里|门外", 1, 3, "书包里 nghĩa là trong cặp sách.", "Where does Xiaohei like to sleep best?", "书包里 means inside the schoolbag.", "On the table|In the schoolbag|Outside the door"),
        q("Điện thoại màu gì?", "电话是什么颜色的？", "黑|红|白", 1, 9, "红色 là màu đỏ.", "What color is the phone?", "红 means red.", "Black|Red|White"),
        q("Cô bé trên điện thoại nói gì?", "电话里的女孩说什么？", "开门|别开门|吃饭", 1, 11, "别开门 nghĩa là đừng mở cửa.", "What does the girl on the phone say?", "别开门 means don’t open the door.", "Open the door|Don’t open the door|Eat"),
      ],
    },
    {
      title: "谁在外面？",
      name: "Ai ở ngoài đó?",
      enName: "Who’s Outside?",
      theme: "Vị trí và so sánh",
      enTheme: "Position and comparisons",
      py: "Shéi zài wàimiàn?",
      pattern: "A 和 B 一样 + tính từ",
      tip: "Dùng 一样 để nói hai người hoặc vật giống nhau ở một điểm.",
      tipEn: "Use 一样 to say two people or things share a quality.",
      example: "她和我一样高。",
      exampleVi: "Cô ấy cao bằng mình.",
      exampleEn: "She’s as tall as I am.",
      focus: ["抱", "外面", "站", "一样", "高", "声音", "害怕", "向", "左", "走", "手", "放", "让", "看见"],
      lines: [
        { zh: "我抱着小黑走到门口。", vi: "Mình ôm Tiểu Hắc đi ra cửa.", en: "I carry Xiaohei over to the door." },
        { zh: "外面站着一个人。", vi: "Bên ngoài có một người đang đứng.", en: "Someone is standing outside." },
        { zh: "她和我一样高。", vi: "Cô ấy cao bằng mình.", en: "She’s as tall as I am." },
        { zh: "我问：“谁在外面？”", vi: "Mình hỏi: “Ai ở ngoài đó?”", en: "I ask, “Who’s outside?”" },
        { zh: "她说：“小紫，是我！”", vi: "Cô ấy nói: “Tiểu Tử, là mình đây!”", en: "She says, “Xiaozi, it’s me!”" },
        { zh: "那是我的声音。", vi: "Đó là giọng của mình.", en: "It’s my voice." },
        { zh: "我有点儿害怕。", vi: "Mình hơi sợ.", en: "I’m a little scared." },
        { zh: "我向左走，她也向左走。", vi: "Mình bước sang trái, cô ấy cũng bước sang trái.", en: "I step to the left. She steps to the left, too." },
        { zh: "我把手放在门上。", vi: "Mình đặt tay lên cửa.", en: "I put my hand on the door." },
        { zh: "她的手也在那儿。", vi: "Tay cô ấy cũng ở đó.", en: "Her hand is there, too." },
        { zh: "电话里的女孩说：“别让她看见你的猫。”", vi: "Cô bé trên điện thoại nói: “Đừng để cô ta thấy mèo của bạn.”", en: "The girl on the phone says, “Don’t let her see your cat.”" },
      ],
      questions: [
        q("Tiểu Tử đang ôm ai?", "小紫抱着谁？", "妈妈|小黑|女孩", 1, 0, "抱着 nghĩa là đang ôm.", "Who is Xiaozi holding?", "抱着 means holding in one’s arms.", "Mom|Xiaohei|The girl"),
        q("Ngoài cửa có mấy người?", "门外有几个人？", "一个|两个|没有人", 0, 1, "一个人 nghĩa là một người.", "How many people are outside the door?", "一个人 means one person.", "One|Two|Nobody"),
        q("Ai cao hơn?", "谁更高？", "小紫|外面的人|一样高", 2, 2, "一样高 nghĩa là cao bằng nhau.", "Who is taller?", "一样高 means the same height.", "Xiaozi|The person outside|The same height"),
        q("Tiểu Tử nghe thấy giọng của ai?", "小紫听见谁的声音？", "妈妈|自己|小黑", 1, 5, "我的声音 là giọng của chính mình.", "Whose voice does Xiaozi hear?", "Xiaozi recognizes her own voice.", "Mom|Her own|Xiaohei"),
        q("Người ngoài cửa cũng đi về phía nào?", "外面的人也向哪里走？", "右|左|后面", 1, 7, "向左走 nghĩa là đi sang trái.", "Which way does the person outside move?", "向左走 means to walk to the left.", "Right|Left|Back"),
      ],
    },
    {
      title: "两个我",
      name: "Hai phiên bản của tôi",
      enName: "Two of Me",
      theme: "Số lượng và vị trí",
      enTheme: "Quantities and locations",
      py: "Liǎng ge wǒ",
      pattern: "把 + tân ngữ + 放在 + nơi chốn",
      tip: "Dùng mẫu này để nói đặt một vật ở đâu.",
      tipEn: "Use this pattern to say where you put something.",
      example: "我把小黑放在桌子下面。",
      exampleVi: "Mình đặt Tiểu Hắc dưới bàn.",
      exampleEn: "I put Xiaohei under the table.",
      focus: ["把", "放", "下面", "知道", "对", "记得", "下午", "低头", "不见", "喵", "快", "开门"],
      lines: [
        { zh: "我把小黑放在桌子下面。", vi: "Mình đặt Tiểu Hắc dưới bàn.", en: "I put Xiaohei under the table." },
        { zh: "我问：“你们谁是小紫？”", vi: "Mình hỏi: “Ai trong hai người là Tiểu Tử?”", en: "I ask, “Which one of you is Xiaozi?”" },
        { zh: "外面的人说：“我知道你今天吃了什么。”", vi: "Người bên ngoài nói: “Tôi biết hôm nay bạn đã ăn gì.”", en: "The person outside says, “I know what you ate today.”" },
        { zh: "“你吃了两个苹果。”", vi: "“Bạn đã ăn hai quả táo.”", en: "“You ate two apples.”" },
        { zh: "她说得对。", vi: "Cô ấy nói đúng.", en: "She’s right." },
        { zh: "然后我想起来了。", vi: "Rồi mình nhớ ra.", en: "Then I remember." },
        { zh: "下午她也在门外吗？", vi: "Buổi chiều cô ấy cũng ở ngoài cửa sao?", en: "Was she outside the door this afternoon, too?" },
        { zh: "电话里的女孩说：“看看桌子下面。”", vi: "Cô bé trên điện thoại nói: “Nhìn xuống dưới bàn đi.”", en: "The girl on the phone says, “Look under the table.”" },
        { zh: "我低头一看，小黑不见了！", vi: "Mình cúi xuống nhìn, Tiểu Hắc đã biến mất!", en: "I look down. Xiaohei is gone!" },
        { zh: "我听见门外传来一声喵。", vi: "Mình nghe một tiếng meo từ ngoài cửa.", en: "I hear a meow from outside the door." },
        { zh: "“你的猫在我这儿，快开门！”", vi: "“Mèo của bạn đang ở chỗ tôi, mở cửa mau!”", en: "“Your cat’s out here with me. Hurry up and open the door!”" },
      ],
      questions: [
        q("Tiểu Tử đặt mèo ở đâu?", "小紫把猫放在哪里？", "书包里|桌子下面|门外", 1, 0, "桌子下面 nghĩa là dưới bàn.", "Where does Xiaozi put the cat?", "桌子下面 means under the table.", "In the schoolbag|Under the table|Outside"),
        q("Tiểu Tử đã ăn gì?", "小紫吃了什么？", "苹果|面包|米饭", 0, 3, "苹果 nghĩa là táo.", "What did Xiaozi eat?", "苹果 means apple.", "Apples|Bread|Rice"),
        q("Cô ấy ăn mấy quả táo?", "她吃了几个苹果？", "一个|两个|三个", 1, 3, "两个 nghĩa là hai.", "How many apples did she eat?", "两个 means two.", "One|Two|Three"),
        q("Tiểu Hắc bị làm sao?", "小黑怎么了？", "睡觉|不见了|吃饭", 1, 8, "不见了 nghĩa là biến mất.", "What happened to Xiaohei?", "不见了 means the cat is gone.", "Asleep|Gone|Eating"),
        q("Tiếng meo đến từ đâu?", "喵的声音从哪里来？", "书包里|门外|桌子上", 1, 9, "门外 nghĩa là ngoài cửa.", "Where did the meow come from?", "门外 means outside the door.", "Schoolbag|Outside the door|On the table"),
      ],
    },
    {
      title: "小黑去哪儿了？",
      name: "Tiểu Hắc đi đâu rồi?",
      enName: "Where Did Xiaohei Go?",
      theme: "Câu hỏi và phủ định",
      enTheme: "Questions and negatives",
      py: "Xiǎohēi qù nǎr le?",
      pattern: "没 + động từ",
      tip: "Dùng 没 để nói việc đã không xảy ra. Dùng 别 để bảo ai đừng làm gì.",
      tipEn: "Use 没 to say something did not happen. Use 别 to tell someone not to do something.",
      example: "我没开门。",
      exampleVi: "Mình đã không mở cửa.",
      exampleEn: "I didn’t open the door.",
      focus: ["想", "先", "问", "笑", "都", "没", "又", "近", "打开", "伸出", "小声", "声音", "离开"],
      lines: [
        { zh: "我很想开门。", vi: "Mình rất muốn mở cửa.", en: "I really want to open the door." },
        { zh: "可是我想先问她一个问题。", vi: "Nhưng mình muốn hỏi cô ấy một câu trước.", en: "But first, I want to ask her a question." },
        { zh: "“小黑的哪只脚是白的？”", vi: "“Chân nào của Tiểu Hắc màu trắng?”", en: "“Which of Xiaohei’s paws is white?”" },
        { zh: "外面的人笑了。", vi: "Người bên ngoài cười.", en: "The person outside laughs." },
        { zh: "“当然四只脚都是黑的！”", vi: "“Tất nhiên cả bốn chân đều đen!”", en: "“All four paws are black, of course!”" },
        { zh: "我没开门。", vi: "Mình không mở cửa.", en: "I don’t open the door." },
        { zh: "我又听见一声喵。", vi: "Mình lại nghe một tiếng meo.", en: "I hear another meow." },
        { zh: "这次声音很近。", vi: "Lần này tiếng kêu rất gần.", en: "This time, it sounds very close." },
        { zh: "我打开书包。", vi: "Mình mở cặp sách.", en: "I open my schoolbag." },
        { zh: "一只白脚伸了出来。", vi: "Một bàn chân trắng thò ra.", en: "A white paw reaches out." },
        { zh: "小黑在里面！", vi: "Tiểu Hắc ở trong đó!", en: "Xiaohei is inside!" },
        { zh: "我小声说：“别出声。”", vi: "Mình thì thầm: “Đừng lên tiếng.”", en: "I whisper, “Don’t make a sound.”" },
        { zh: "外面的人走开了。", vi: "Người bên ngoài bỏ đi.", en: "The person outside walks away." },
      ],
      questions: [
        q("Tiểu Tử hỏi về bộ phận nào của Tiểu Hắc?", "小紫问小黑的什么？", "眼睛|脚|尾巴", 1, 2, "脚 nghĩa là chân.", "What part of Xiaohei does Xiaozi ask about?", "脚 means paw.", "Eyes|Paw|Tail"),
        q("Người ngoài cửa nói bốn chân màu gì?", "外面的人说四只脚是什么颜色？", "白|黑|红", 1, 4, "都是黑的 nghĩa là đều màu đen.", "What color does she say the paws are?", "都是黑的 means all black.", "White|Black|Red"),
        q("Tiểu Tử có mở cửa không?", "小紫开门了吗？", "开了|没开|不知道", 1, 5, "没开 nghĩa là không mở.", "Did Xiaozi open the door?", "没开 means she didn’t open it.", "Yes|No|Unknown"),
        q("Lần này tiếng meo nghe thế nào?", "这次喵的声音怎么样？", "很远|很近|没有", 1, 7, "很近 nghĩa là rất gần.", "What does the meow sound like?", "很近 means very close.", "Far|Close|Silent"),
        q("Tiểu Tử mở cái gì?", "小紫打开了什么？", "门|书包|电话", 1, 8, "书包 là cặp sách.", "What does Xiaozi open?", "She opens her 书包.", "The door|The schoolbag|The phone"),
      ],
    },
    {
      title: "明天见",
      name: "Hẹn gặp ngày mai",
      enName: "See You Tomorrow",
      theme: "Ngày tháng và trình tự",
      enTheme: "Dates and sequences",
      py: "Míngtiān jiàn",
      pattern: "又 + động từ + 了",
      tip: "Dùng 又 khi một việc xảy ra thêm lần nữa.",
      tipEn: "Use 又 when something happens again.",
      example: "红色电话又响了。",
      exampleVi: "Điện thoại đỏ lại reo.",
      exampleEn: "The red phone rings again.",
      focus: ["又", "日期", "十月", "四", "明天", "马上", "昨天", "外面", "只", "白"],
      lines: [
        { zh: "电话里的女孩问：“今天几号？”", vi: "Cô bé trên điện thoại hỏi: “Hôm nay ngày mấy?”", en: "The girl on the phone asks, “What’s today’s date?”" },
        { zh: "“十月三日。”", vi: "“Ngày 3 tháng 10.”", en: "“October 3.”" },
        { zh: "她说：“我这里是十月四日。”", vi: "Cô ấy nói: “Chỗ tôi là ngày 4 tháng 10.”", en: "She says, “It’s October 4 where I am.”" },
        { zh: "我想再问，可是电话没有声音了。", vi: "Mình muốn hỏi thêm, nhưng điện thoại đã im.", en: "I want to ask more, but the line has gone silent." },
        { zh: "第二天晚上，又是十二点。", vi: "Tối hôm sau, lại là mười hai giờ.", en: "The next night, it’s midnight again." },
        { zh: "红色电话又响了。", vi: "Điện thoại đỏ lại reo.", en: "The red phone rings again." },
        { zh: "我拿起电话。", vi: "Mình nhấc máy.", en: "I pick up the phone." },
        { zh: "我听见昨天的自己说：“喂？”", vi: "Mình nghe chính mình của ngày hôm qua nói: “A lô?”", en: "I hear myself from yesterday say, “Hello?”" },
        { zh: "我马上说：“小紫，别开门！”", vi: "Mình lập tức nói: “Tiểu Tử, đừng mở cửa!”", en: "I immediately say, “Xiaozi, don’t open the door!”" },
        { zh: "小黑从书包里看着我。", vi: "Tiểu Hắc từ trong cặp nhìn mình.", en: "Xiaohei is watching me from inside my schoolbag." },
        { zh: "我看了看门外。", vi: "Mình nhìn ra ngoài cửa.", en: "I take a look outside the door." },
        { zh: "今天门外没有人。", vi: "Hôm nay ngoài cửa không có ai.", en: "Today, there’s no one outside." },
        { zh: "只有一只黑猫。", vi: "Chỉ có một chú mèo đen.", en: "Just a black cat." },
        { zh: "它有四只白脚。", vi: "Nó có bốn bàn chân trắng.", en: "It has four white paws." },
        { zh: "“明天见，小紫。”", vi: "“Mai gặp nhé, Tiểu Tử.”", en: "“See you tomorrow, Xiaozi.”" },
      ],
      questions: [
        q("Tiểu Tử nói hôm nay là ngày nào?", "小紫说今天是几月几日？", "十月三日|十月四日|十月二日", 0, 1, "十月三日 là ngày 3 tháng 10.", "What date does Xiaozi say it is?", "十月三日 is October 3.", "October 3|October 4|October 2"),
        q("Chỗ cô bé kia là ngày nào?", "女孩那里是几号？", "三日|四日|五日", 1, 2, "Cô ấy nói là ngày 4, muộn hơn một ngày.", "What date is it where the girl is?", "She says October 4, one day later.", "The 3rd|The 4th|The 5th"),
        q("Tiểu Tử nghe ai nói “A lô”?", "小紫听见谁说“喂”？", "妈妈|昨天的自己|小黑", 1, 7, "昨天的自己 là chính mình của ngày hôm qua.", "Who says hello?", "昨天的自己 means her yesterday self.", "Mom|Yesterday’s self|Xiaohei"),
        q("Tiểu Hắc đang ở đâu?", "小黑在哪里？", "门外|书包里|桌子下", 1, 9, "Tiểu Hắc nhìn ra từ trong cặp.", "Where is Xiaohei?", "Xiaohei is looking out from the schoolbag.", "Outside|In the schoolbag|Under the table"),
        q("Mèo ngoài cửa có mấy bàn chân trắng?", "门外的猫有几只白脚？", "一只|两只|四只", 2, 13, "四只白脚 nghĩa là bốn bàn chân trắng.", "How many white paws does the outside cat have?", "四只白脚 means four white paws.", "One|Two|Four"),
      ],
    },
  ];
  return chapters;
}

function q(vi, zh, options, answer, evidence, whyVi, en, whyEn, optionsEn) {
  return { vi, zh, options, answer, evidence, whyVi, en, whyEn, optionsEn };
}

const APPLES_VI_EN = [
  [
    ["Hôm nay là Chủ nhật. Bố mua ba quả táo.", "Today is Sunday. Dad bought three apples."],
    ["Mình hỏi: “Bố ơi, ba quả táo này cho ai?”", "I ask, “Dad, who are these three apples for?”"],
    ["“Một quả cho bố, một quả cho con, một quả cho mẹ.”", "“One for me, one for you, and one for Mom.”"],
    ["Mình nói: “Được! Con đi gọi mẹ.”", "I say, “Okay! I’ll go get Mom.”"],
    ["Mẹ đến. Chúng mình nhìn lên bàn.", "Mom comes. We look at the table."],
    ["Một, hai… còn quả kia đâu?", "One, two… where is the other one?"],
  ],
  [
    ["“Bố ăn một quả rồi à?”", "“Dad, did you eat one?”"],
    ["“Không mà. Con xem, bố đang uống nước.”", "“No. Look, I’m drinking water.”"],
    ["“Mẹ ơi, là mẹ phải không?”", "“Mom, was it you?”"],
    ["Mẹ cười: “Mẹ mới đến mà!”", "Mom laughs. “I just got here!”"],
    ["Rộp, rộp.", "Crunch, crunch."],
    ["Mình hỏi: “Ai đang ăn táo?”", "I ask, “Who is eating an apple?”"],
    ["Mẹ nói: “Con nhìn xuống dưới bàn xem.”", "Mom says, “Look under the table.”"],
  ],
  [
    ["Dưới bàn có một quả táo đỏ.", "There is a red apple under the table."],
    ["Sau quả táo có hai bàn tay nhỏ!", "Behind the apple are two tiny paws!"],
    ["“Tiểu Mễ! Là cậu à!”", "“Xiaomi! It’s you!”"],
    ["Tiểu Mễ là chú chuột hamster nhỏ của mình. Nó cũng thích ăn táo.", "Xiaomi is my little hamster. It likes apples too."],
    ["Mình hỏi: “Bố ơi, mai bố mua mấy quả táo?”", "I ask, “Dad, how many apples will you buy tomorrow?”"],
    ["Bố nói: “Ba quả.”", "Dad says, “Three.”"],
    ["“Thế còn Tiểu Mễ?”", "“What about Xiaomi?”"],
    ["“Con với nó ăn chung một quả!”", "“Xiaomi and I will share one!”"],
  ],
  [
    ["Chiều thứ Sáu, mình đợi chị ở nhà ga.", "On Friday afternoon, I wait for my sister at the station."],
    ["Trên ghế có một chiếc máy ảnh cũ. Mình cầm lên và chụp một tấm.", "There is an old camera on the bench. I pick it up and take a photo."],
    ["Tấm ảnh từ từ hiện ra. Là nhà ga này, vẫn chiếc ghế này.", "The photo slowly appears. It is this station, and this bench."],
    ["Nhưng trong ảnh trời đang mưa to. Trên ghế có một chiếc ô vàng.", "But in the photo it is pouring. There is a yellow umbrella on the bench."],
    ["Mình ngẩng lên nhìn trời. Không có lấy một đám mây.", "I look up at the sky. There is not a single cloud."],
  ],
  [
    ["Mình giao máy ảnh cho nhân viên nhà ga và mang tấm ảnh về nhà.", "I give the camera to a station worker and take the photo home."],
    ["Chiều hôm sau, chị lại bảo mình ra ga đón chị.", "The next afternoon, my sister asks me to meet her at the station again."],
    ["Mình vừa tới thì trời đổ mưa to.", "As soon as I arrive, it starts pouring."],
    ["Một cậu bé chạy tới, đặt một chiếc ô vàng lên ghế.", "A little boy runs over and puts a yellow umbrella on the bench."],
    ["Mình lấy tấm ảnh hôm qua ra. Ngay cả chú thỏ trắng trên ô cũng giống hệt!", "I take out yesterday’s photo. Even the little white rabbit on the umbrella is the same!"],
  ],
  [
    ["Mình hỏi cậu bé: “Đây là ô của em à?”", "I ask him, “Is this your umbrella?”"],
    ["Cậu nói: “Của chị em. Chị bảo em đợi ở đây.”", "He says, “It’s my sister’s. She told me to wait here.”"],
    ["Mình nhìn lại tấm ảnh. Trong ảnh có ô, nhưng không có cậu bé.", "I look at the photo again. The umbrella is there, but the boy is not."],
    ["“Chị em đi chuyến mấy giờ?”", "“What time is your sister’s train?”"],
    ["“Chuyến bốn giờ.”", "“The four o’clock one.”"],
    ["Mình nhìn điện thoại. Đã bốn giờ rưỡi.", "I look at my phone. It is already four thirty."],
  ],
  [
    ["“Hai người hẹn gặp ở đâu?”", "“Where are you meeting?”"],
    ["“Chị nói ở chiếc ghế dài trước cửa nhà ga.”", "“My sister said by the bench at the station entrance.”"],
    ["Mình nhớ ra. Nhà ga có hai cổng, cổng đông và cổng tây.", "I remember. The station has two gates, east and west."],
    ["Mình nhờ nhân viên gọi điện giúp.", "I ask a worker to help make a call."],
    ["Hóa ra chị cậu bé vẫn đang đợi ở cổng tây!", "It turns out his sister has been waiting at the west gate!"],
    ["Cậu bé vui quá chạy đi vài bước, rồi quay lại.", "The boy happily runs a couple of steps, then comes back."],
    ["“Chiếc ô này, em cho chị mượn trước nhé!”", "“You can borrow this umbrella for now!”"],
  ],
  [
    ["Mình đặt ô lại lên ghế và đi cùng cậu tìm chị.", "I put the umbrella back on the bench and go with him to find his sister."],
    ["Đến cửa, mình ngoảnh lại nhìn.", "At the entrance, I look back."],
    ["Mưa to, một chiếc ô vàng, một chiếc ghế trống. Giống hệt trong ảnh.", "Heavy rain, a yellow umbrella, an empty bench. Just like the photo."],
    ["Lúc đó chị mình đến. Trên tay chị là chiếc máy ảnh cũ.", "Then my sister arrives. She is holding that old camera."],
    ["“Sao em biết chị để quên máy ảnh ở đây?”", "“How did you know I left the camera here?”"],
    ["Mình không trả lời. Mình kéo chị lại và chụp một tấm.", "I don’t answer. I pull her over and take a photo."],
    ["Trong ảnh, hai chị em đang ăn dưa hấu ở bờ biển.", "In the photo, the two of us are eating watermelon by the sea."],
    ["Chị nhìn mình: “Mai muốn ra biển không?”", "My sister looks at me. “Want to go to the seaside tomorrow?”"],
  ],
];

const RACE_VI_EN = [
  ["Ông năm nay sáu mươi tám tuổi, gần đây sáng nào cũng đi chạy bộ.", "Grandpa is sixty-eight. Lately he goes running every morning."],
  ["Chủ nhật, ông sẽ tham gia cuộc thi của trường.", "On Sunday he will join the school race."],
  ["“Ông ơi, ông muốn chạy về nhất không?”", "“Grandpa, do you want to finish first?”"],
  ["“Ông muốn chạy về cuối.”", "“I want to finish last.”"],
  ["Mình tưởng ông đùa. Nhưng ông rất nghiêm túc.", "I thought he was joking. But he was serious."],
  ["Hồi nhỏ, mình sợ nhất giờ thể dục.", "When I was little, PE was the class I dreaded most."],
  ["Các bạn đã chạy xong, mình vẫn ở phía sau.", "The other classmates had finished, and I was still behind."],
  ["Mọi người đứng đó đợi mình, mặt mình càng lúc càng đỏ.", "Everyone stood there waiting for me, and my face grew redder and redder."],
  ["Chỉ có ông vừa chạy cùng mình, vừa kể chuyện.", "Only Grandpa ran with me and told me stories."],
  ["Mỗi lần chạy tới cổng trường thì câu chuyện vừa hết.", "Each time we reached the school gate, the story ended."],
  ["Ngày thi, mình và ông cùng chạy.", "On race day, Grandpa and I ran together."],
  ["Lúc đầu, ông chạy phía trước mình.", "At first, he ran ahead of me."],
  ["Chạy được nửa đường, ông bỗng chậm lại.", "Halfway through, he suddenly slowed down."],
  ["Mình ngoảnh lại, một cậu bé mặc áo trắng đã dừng lại.", "I looked back. A boy in a white shirt had stopped."],
  ["Cậu nói nhỏ: “Em không muốn chạy nữa. Mọi người đang đợi em.”", "He said quietly, “I don’t want to run anymore. Everyone is waiting for me.”"],
  ["Ông bước đến bên cậu, hỏi cậu thích nghe chuyện gì.", "Grandpa walked over and asked what stories he liked."],
  ["“Em thích nghe chuyện mèo con.”", "“I like stories about kittens.”"],
  ["“Được. Ngày xưa có một chú mèo, nó đặc biệt thích ăn dưa hấu.”", "“All right. Once there was a cat that especially loved watermelon.”"],
  ["Cậu bé cười. Cậu vừa nghe, vừa từ từ chạy tiếp.", "The boy smiled. Listening, he slowly started running again."],
  ["Mình hơi sốt ruột. Chuyện của ông, mình đều đã nghe rồi.", "I was a little anxious. I had already heard all of Grandpa’s stories."],
  ["Gần tới đích, cậu bé hỏi: “Rồi sao nữa?”", "Near the finish, the boy asked, “What happened next?”"],
  ["Ông nhìn mình: “Rồi sao nữa? Cháu hỏi chị ấy đi.”", "Grandpa looked at me. “Next? Ask her.”"],
  ["Mình nói: “Sau đó, chú mèo mở một tiệm dưa hấu.”", "I said, “After that, the cat opened a watermelon shop.”"],
  ["Cậu bé vừa cười vừa chạy qua đích. Ông về cuối cùng.", "The boy smiled and ran across the finish line. Grandpa arrived last."],
  ["Cuối cùng mình hiểu ra. Chỉ cần ông chạy cuối, sẽ không có đứa trẻ nào phải chạy một mình.", "At last I understood. As long as Grandpa ran last, no child would have to run alone."],
  ["Trên đường về, ông hỏi mình: “Tiệm dưa hấu đó, sau này thế nào?”", "On the way home, Grandpa asked me, “What happened to that watermelon shop later?”"],
];

const SHORE_VI_EN = [
  ["Mùa hè năm ngoái, mình và chị ra biển chơi.", "Last summer, my sister and I went to the seaside."],
  ["Mình đang rửa chân thì một cái chai chạm vào chân.", "I was washing my feet when a bottle bumped against them."],
  ["Cái chai màu xanh, bên trong có một lá thư.", "The bottle was green, and there was a letter inside."],
  ["Trên thư chỉ có một câu: “Tiểu Nguyệt, bạn còn hát không?”", "The letter had only one sentence: “Xiaoyue, do you still sing?”"],
  ["Mình cũng tên là Tiểu Nguyệt.", "My name is Xiaoyue too."],
  ["Chị nói: “Em xem, đây là lá thư từ mười năm trước.”", "My sister said, “Look, this letter is from ten years ago.”"],
  ["Mười năm trước, mình mới tám tuổi.", "Ten years ago, I was only eight."],
  ["Mặt sau lá thư có một bức vẽ nhỏ.", "On the back of the letter was a tiny drawing."],
  ["Trong tranh có một cây cầu, bên cầu có ba cái cây.", "The drawing showed a bridge, with three trees beside it."],
  ["Mình muốn biết ai đã viết lá thư này.", "I wanted to know who wrote this letter."],
  ["Chúng mình ra khỏi nhà hàng, đi sang trái mười phút.", "We left the restaurant and walked left for ten minutes."],
  ["Tìm thấy cầu rồi, nhưng ở đây chỉ còn hai cái cây.", "We found the bridge, but there were only two trees here."],
  ["Một ông đang uống trà dưới gốc cây.", "An old man was drinking tea under a tree."],
  ["Ông nói: “Năm ngoái mưa to, cái cây nhỏ kia đổ rồi.”", "He said, “Last year a heavy rain knocked that little tree down.”"],
  ["Ông nhìn bức vẽ và cười: “Đây chẳng phải em vẽ sao?”", "He saw the drawing and smiled. “Didn’t you draw this?”"],
  ["Ông nói: “Hồi nhỏ, mùa hè năm nào em cũng đến đây.”", "He said, “When you were little, you came here every summer.”"],
  ["“Em thích hát, nhưng sợ người khác nghe thấy.”", "“You liked to sing, but you were afraid others would hear.”"],
  ["“Thế nên em hát cho cây nhỏ nghe.”", "“So you sang to the little tree.”"],
  ["Ông vừa hát, mình liền nhớ ra.", "As soon as he sang, I remembered."],
  ["Lá thư đó là mình viết cho chính mình!", "That letter was written by me, to myself!"],
  ["Chị hỏi: “Em định trả lời thư thế nào?”", "My sister asked, “How will you answer the letter?”"],
  ["Mình không cầm bút. Mình đứng giữa hai cái cây.", "I didn’t pick up a pen. I stood between the two trees."],
  ["Lần này, mình hát to bài hát đó.", "This time, I sang that song out loud."],
  ["Chị và ông cũng cùng hát theo.", "My sister and the old man started singing too."],
  ["Buổi tối, mình bỏ lá thư lại vào chai và mang về nhà.", "In the evening, I put the letter back in the bottle and took it home."],
];

const TIME_VI_EN = [
  ["Tối hôm đó, mình lại tăng ca ở công ty.", "That evening, I was working overtime at the company again."],
  ["Còn một tiếng nữa là đến sinh nhật chị.", "In one hour, it would be my sister’s birthday."],
  ["Trên đường về, mình phát hiện một cửa hàng bán thời gian.", "On the way home, I found a shop that sold time."],
  ["Ông chủ nói: “Chúng tôi không lấy tiền.”", "The owner said, “We don’t take money.”"],
  ["“Nếu bạn bằng lòng quên một chuyện, bạn sẽ có thêm một tiếng.”", "“If you are willing to forget one thing, you can have one more hour.”"],
  ["Mình nhớ lại ngày đầu tiên thi không tốt.", "I remembered the first day I did badly on an exam."],
  ["Mình đưa ký ức ngày đó cho ông chủ.", "I gave the memory of that day to the owner."],
  ["Ông ấy vặn chiếc đồng hồ trên tường lùi lại một tiếng.", "He turned the clock on the wall back by one hour."],
  ["Mình lập tức chạy đi mua một chiếc bánh.", "I immediately ran to buy a cake."],
  ["Về đến nhà, chị vừa hay mở cửa.", "When I got home, my sister happened to open the door."],
  ["Lúc ăn bánh, chị hỏi: “Em còn nhớ lần thi đó không?”", "While we ate the cake, my sister asked, “Do you still remember that exam?”"],
  ["“Em đã khóc rất lâu, chị đi cùng em suốt hai tiếng.”", "“You cried for a long time, and I walked with you for two hours.”"],
  ["Mình cười hỏi: “Chị đang nói ai vậy?”", "I smiled and asked, “Who are you talking about?”"],
  ["Chị không cười.", "My sister did not smile."],
  ["Sau đó, mỗi lần việc quá nhiều, mình đều đến cửa hàng đó.", "After that, whenever work was too busy, I went to that shop."],
  ["Một tháng sau, mình thấy một tấm ảnh cũ ở nhà.", "A month later, I found an old photo at home."],
  ["Trong ảnh, một người phụ nữ đang cõng mình đi trong mưa.", "In the photo, a woman was carrying me through the rain."],
  ["Mình nhận ra chiếc ô đỏ đó, nhưng không nhớ nổi tên cô ấy.", "I recognized that red umbrella, but I could not recall her name."],
  ["Mình cầm tấm ảnh chạy về cửa hàng.", "I took the photo and ran back to the shop."],
  ["Ông chủ nói: “Bạn không chỉ quên chuyện buồn, mà còn quên người đã ở bên bạn lúc đó.”", "The owner said, “You forgot not only the sad thing, but also the person who stayed with you then.”"],
  ["“Có thể trả lại ký ức cho tôi không?” Ông chủ lắc đầu.", "“Can you give the memory back to me?” The owner shook his head."],
  ["Mình gọi điện về nhà trước, rồi từ từ đi tới bên cầu.", "I called home first, then slowly walked to the bridge."],
  ["Người phụ nữ trong ảnh cầm ô đỏ, đang đợi mình ở đó.", "The woman from the photo was waiting there, holding the red umbrella."],
  ["Cô ấy nói: “Chị là chị của em. Hồi nhỏ, em sợ mưa nhất.”", "She said, “I’m your sister. When you were little, you were most afraid of rain.”"],
  ["Mình nắm tay chị: “Chị kể từ từ cho em nghe nhé. Hôm nay em có thời gian.”", "I took her hand. “Tell me slowly. Today I have time.”"],
];

function splitCounts(total, parts) {
  const base = Math.floor(total / parts);
  const extra = total % parts;
  const sizes = Array.from({ length: parts }, (_, i) => base + (i < extra ? 1 : 0));
  return sizes;
}

function chunk(list, sizes) {
  const out = [];
  let i = 0;
  for (const size of sizes) {
    out.push(list.slice(i, i + size));
    i += size;
  }
  return out;
}

function simpleQuestions(lines) {
  // Build 4 factual questions from the chapter when no original quiz survived.
  const picks = [0, Math.min(1, lines.length - 1), Math.min(2, lines.length - 1), lines.length - 1];
  const uniq = [...new Set(picks)];
  return uniq.slice(0, 4).map((idx, n) => {
    const line = lines[idx];
    const others = lines.filter((_, i) => i !== idx);
    const distractors = [
      others[n % others.length] || { zh: "不知道。", en: "I do not know." },
      others[(n + 1) % others.length] || { zh: "没有。", en: "No." },
    ];
    const packed = [line, distractors[0], distractors[1]];
    const rot = n % 3;
    const rotated = packed.slice(rot).concat(packed.slice(0, rot));
    const answer = rotated.findIndex((item) => item.zh === line.zh);
    return {
      vi: `Câu nào đúng với đoạn: “${line.vi}”?`,
      zh: "哪一句和这一段的意思一样？",
      options: rotated.map((item) => item.zh).join("|"),
      answer,
      evidence: idx,
      whyVi: `Câu dẫn chứng: ${line.zh}`,
      en: "Which line matches this part of the story?",
      whyEn: `The supporting line is: ${line.en}`,
      optionsEn: rotated.map((item) => item.en).join("|"),
    };
  });
}

function parseMeta(file) {
  return heredocLines(read(file))
    .filter((line) => line.includes("|"))
    .map((line) => {
      const p = line.split("|");
      return {
        title: p[0],
        py: p[1],
        name: p[2],
        enName: p[3],
        theme: p[4],
        enTheme: p[5],
        focus: (p[6] || "").split(/\s+/).filter(Boolean),
        pattern: p[7],
        tip: p[8],
        tipEn: p[9],
        example: p[10],
        exampleVi: p[11],
        exampleEn: p[12],
      };
    });
}

function parseQuizMarked(file, chapterCount, per = 5) {
  const rows = heredocLines(read(file)).filter((line) => /^\d+\s/.test(line) || line.includes("|"));
  const questions = [];
  for (const line of rows) {
    if (!line.includes("|")) continue;
    const parts = line.split("|");
    const head = parts[0];
    const evidence = Number(head.split(/\s+/)[0]);
    const zh = head.replace(/^\d+\s+/, "");
    const py = parts[1];
    const vi = parts[2];
    const en = parts[3];
    const rawOpts = (parts[4] || "").trim().split(/\s+/);
    let answer = rawOpts.findIndex((o) => o.startsWith("*"));
    const options = rawOpts.map((o) => o.replace(/^\*/, ""));
    if (answer < 0) answer = 0;
    questions.push({
      evidence,
      zh,
      py,
      vi,
      en,
      options: options.join("|"),
      answer,
      whyVi: `Đáp án là ${options[answer]}.`,
      whyEn: `The answer is ${options[answer]}.`,
      optionsEn: options.join("|"),
    });
  }
  const grouped = [];
  for (let i = 0; i < chapterCount; i++) grouped.push(questions.slice(i * per, i * per + per));
  return grouped;
}

function parseQ10() {
  let rows = heredocLines(read("q10.txt")).filter((line) => line.includes("|"));
  // make10.py corrections
  rows = rows.map((line, i) => {
    if (i === 0) return line.replace("星期五 星期天 明天", "星期五 星期天 星期一");
    if (i === 27) return "2 照片里有男孩吗？|Zhàopiàn lǐ yǒu nánhái ma?|Trong ảnh có cậu bé không?|Is the boy in the photo?|有 不知道 没有";
    if (i === 30) return line.replace(/^1 /, "1 ");
    return line;
  });
  const answers = "1021010210201201021020120102121020120120";
  // The source answer key is 40 digits. Rebuild from the documented string in make10.py.
  const key = "10210" + "10210" + "20120" + "10210" + "20120" + "10212" + "10210" + "20120";
  return rows.map((line, i) => {
    const parts = line.split("|");
    const evidence = Number(parts[0].split(/\s+/)[0]);
    const zh = parts[0].replace(/^\d+\s+/, "");
    const options = parts[4].trim().split(/\s+/);
    const answer = Number(key[i]);
    return {
      evidence,
      zh,
      py: parts[1],
      vi: parts[2],
      en: parts[3],
      options: options.join("|"),
      answer,
      whyVi: `Đáp án là ${options[answer]}。`.replace("。", "."),
      whyEn: `The answer is ${options[answer]}.`,
      optionsEn: options.join("|"),
    };
  });
}

function parseRichTea() {
  const text = read("rich-tea.md.txt");
  const stories = [];
  const sections = text.split(/\n# /).slice(1);
  for (const section of sections) {
    const lines = section.split("\n");
    const header = lines[0];
    const chapters = [];
    let current = null;
    let buf = [];
    const flushLine = () => {
      if (buf.length >= 3 && current) {
        current.lines.push({ zh: buf[0].trim(), vi: buf[1].trim(), en: buf[2].trim() });
      }
      buf = [];
    };
    for (const raw of lines.slice(1)) {
      const line = raw.trim();
      if (line.startsWith("## ")) {
        flushLine();
        if (current) chapters.push(current);
        const bits = line.slice(3).split("·").map((s) => s.trim());
        current = { title: bits[0], name: bits[1], enName: bits[2], lines: [] };
        continue;
      }
      if (!line) {
        flushLine();
        continue;
      }
      if (line.startsWith("EOF") || line.startsWith("bash ")) continue;
      buf.push(line);
      if (buf.length === 3) flushLine();
    }
    flushLine();
    if (current) chapters.push(current);
    stories.push({ header, chapters });
  }
  return stories;
}

function main() {
  const cat = parseCat();
  if (cat.length !== 3) throw new Error("cat chapters " + cat.length);
  cat.forEach((ch, i) => {
    if (ch.lines.length !== CAT_EN[i].length) {
      throw new Error(`cat chapter ${i} lines ${ch.lines.length} != en ${CAT_EN[i].length}`);
    }
    ch.enName = CAT_EN_META[i].name;
    ch.enTheme = CAT_EN_META[i].theme;
    ch.tipEn = CAT_EN_META[i].tipEn;
    ch.exampleEn = CAT_EN_META[i].exampleEn;
    ch.lines = ch.lines.map((line, j) => ({ ...line, en: CAT_EN[i][j] }));
    if (ch.questions.length !== CAT_Q_EN[i].length) {
      throw new Error(`cat chapter ${i} questions ${ch.questions.length} != en ${CAT_Q_EN[i].length}`);
    }
    ch.questions = ch.questions.map((qq, j) => ({
      ...qq,
      en: CAT_Q_EN[i][j][0],
      whyEn: CAT_Q_EN[i][j][1],
      optionsEn: CAT_Q_EN[i][j][2],
    }));
    ch.pattern = ch.note[0];
    ch.tip = ch.note[1];
    ch.example = ch.note[2];
    ch.exampleVi = ch.note[3];
  });

  const b10 = unescapeBashJson(read("b10.json.txt"));
  const meta10 = parseMeta("meta10.txt");
  const q10 = parseQ10();
  if (b10.length !== 8 || meta10.length !== 8 || q10.length !== 40) {
    throw new Error(`b10 ${b10.length} meta ${meta10.length} q ${q10.length}`);
  }
  const applesTomorrow = b10.map((zhLines, i) => ({
    ...meta10[i],
    lines: zhLines.map((zh, j) => ({ zh, vi: APPLES_VI_EN[i][j][0], en: APPLES_VI_EN[i][j][1] })),
    questions: q10.slice(i * 5, i * 5 + 5),
  }));

  const richTea = parseRichTea();
  const meta12 = parseMeta("meta12.txt");
  const q12 = parseQuizMarked("q12.txt", 9, 5);
  if (richTea.length !== 2) throw new Error("rich/tea stories " + richTea.length);
  const richTeaChapters = [...richTea[0].chapters, ...richTea[1].chapters];
  if (richTeaChapters.length !== 9 || meta12.length !== 9) {
    throw new Error(`rich/tea chapters ${richTeaChapters.length} meta ${meta12.length}`);
  }
  const richTeaBuilt = richTeaChapters.map((ch, i) => ({
    ...meta12[i],
    title: ch.title || meta12[i].title,
    name: ch.name || meta12[i].name,
    enName: ch.enName || meta12[i].enName,
    lines: ch.lines,
    questions: q12[i],
  }));

  const raceRaw = read("race.json.txt");
  const raceStart = raceRaw.indexOf("{");
  const raceEnd = raceRaw.lastIndexOf("}");
  const raceJson = JSON.parse(raceRaw.slice(raceStart, raceEnd + 1).replace(/\\"/g, '"'));
  const raceLines = raceJson.lines.map((zh, i) => ({ zh, vi: RACE_VI_EN[i][0], en: RACE_VI_EN[i][1] }));
  const raceSizes = raceJson.tokens.map((ch) => ch.length);
  // tokens are segmented sentences; lines are the readable sentences. Group lines by chapter using token chapter counts.
  const raceGroups = chunk(raceLines, raceSizes);
  const q13 = parseQuizMarked("q13.txt", 5, 5);
  const raceMeta = [
    ["六十八岁", "Liùshíbā suì", "Sáu mươi tám tuổi", "Sixty-eight", "Gia đình và cuộc thi", "Family and the race", "爷爷 岁 跑步 比赛 最后 名"],
    ["体育课", "Tǐyùkè", "Giờ thể dục", "PE class", "Kỷ niệm tuổi nhỏ", "A childhood memory", "小时候 怕 体育课 越来越 一边 故事"],
    ["比赛那天", "Bǐsài nà tiān", "Ngày thi đấu", "Race day", "Giúp bạn đang dừng lại", "Helping someone who stops", "一半 突然 慢 停 男孩"],
    ["小猫的故事", "Xiǎo māo de gùshi", "Chuyện chú mèo", "The kitten story", "Nghe chuyện và chạy tiếp", "Listening and running again", "听 以前 特别 起来 着急"],
    ["最后一名", "Zuìhòu yì míng", "Người về cuối", "Last place", "Hiểu vì sao ông về cuối", "Why Grandpa finishes last", "终点 后来 终于 明白 只要"],
  ];
  const race = raceGroups.map((lines, i) => ({
    title: raceMeta[i][0],
    py: raceMeta[i][1],
    name: raceMeta[i][2],
    enName: raceMeta[i][3],
    theme: raceMeta[i][4],
    enTheme: raceMeta[i][5],
    focus: raceMeta[i][6].split(" "),
    pattern: i === 1 ? "一边…一边…" : i === 4 ? "只要…就…" : "越来越",
    tip: "Đọc câu dẫn chứng trong chương để hiểu mẫu câu.",
    tipEn: "Read the evidence line in the chapter to see the pattern.",
    example: lines[0].zh,
    exampleVi: lines[0].vi,
    exampleEn: lines[0].en,
    lines,
    questions: q13[i],
  }));

  const v15 = JSON.parse(read("v15-lines.json"));
  const shoreLines = v15.slice(30, 55).map((zh, i) => ({ zh, vi: SHORE_VI_EN[i][0], en: SHORE_VI_EN[i][1] }));
  const timeLines = v15.slice(55, 80).map((zh, i) => ({ zh, vi: TIME_VI_EN[i][0], en: TIME_VI_EN[i][1] }));
  const shoreMeta = [
    ["海边的瓶子", "Hǎibiān de píngzi", "Chiếc chai bên biển", "The bottle by the sea"],
    ["十年以前", "Shí nián yǐqián", "Mười năm trước", "Ten years ago"],
    ["两棵树", "Liǎng kē shù", "Hai cái cây", "Two trees"],
    ["我想起来了", "Wǒ xiǎng qǐlái le", "Mình nhớ ra rồi", "I remember now"],
    ["大声唱", "Dàshēng chàng", "Hát thật to", "Sing out loud"],
  ];
  const timeMeta = [
    ["加班", "Jiābān", "Tăng ca", "Overtime"],
    ["一个小时", "Yí ge xiǎoshí", "Một tiếng", "One hour"],
    ["那次考试", "Nà cì kǎoshì", "Lần thi đó", "That exam"],
    ["旧照片", "Jiù zhàopiàn", "Tấm ảnh cũ", "The old photo"],
    ["今天我有时间", "Jīntiān wǒ yǒu shíjiān", "Hôm nay mình có thời gian", "Today I have time"],
  ];
  function packAuto(lines, meta, pattern) {
    const groups = chunk(lines, splitCounts(lines.length, 5));
    return groups.map((group, i) => ({
      title: meta[i][0],
      py: meta[i][1],
      name: meta[i][2],
      enName: meta[i][3],
      theme: meta[i][2],
      enTheme: meta[i][3],
      focus: [],
      pattern,
      tip: "Chạm vào từ để xem nghĩa, rồi đối chiếu với câu trong truyện.",
      tipEn: "Tap a word to see its meaning, then check the story line.",
      example: group[0].zh,
      exampleVi: group[0].vi,
      exampleEn: group[0].en,
      lines: group,
      questions: simpleQuestions(group),
    }));
  }

  const out = {
    note: "Recovered from original Ziye chat artifacts. wear, suitcase, and gallery come from Ziye-v17-Instant.json examples. outside Chinese was reconstructed line-by-line from the surviving English chapter text because the Chinese source lines were not preserved in the public share.",
    stories: {
      cat: { chapters: cat },
      outside: { chapters: outsideStory() },
      apples: { chapters: applesTomorrow.slice(0, 3) },
      tomorrow: { chapters: applesTomorrow.slice(3) },
      rich: { chapters: richTeaBuilt.slice(0, 4) },
      tea: { chapters: richTeaBuilt.slice(4) },
      race: { chapters: race },
      shore: { chapters: packAuto(shoreLines, shoreMeta, "是…的") },
      time: { chapters: packAuto(timeLines, timeMeta, "不但…还…") },
    },
  };

  for (const [id, story] of Object.entries(out.stories)) {
    for (const ch of story.chapters) {
      if (!ch.lines?.length) throw new Error(id + " empty chapter");
      for (const line of ch.lines) {
        if (!line.zh || !line.vi || !line.en) throw new Error(`${id} missing translation: ${line.zh}`);
      }
    }
    console.log(id, story.chapters.length, "chapters", story.chapters.reduce((n, ch) => n + ch.lines.length, 0), "lines");
  }

  fs.mkdirSync(path.join(root, "content"), { recursive: true });
  fs.writeFileSync(path.join(root, "content/base-recovered.json"), JSON.stringify(out, null, 2));
  console.log("wrote content/base-recovered.json");
}

main();
