// Keep CLI dependencies outside the project that HBuilderX opens.
const { resolve } = require("node:path");
const project = resolve(__dirname, "../uniapp");
process.env.UNI_INPUT_DIR = project;
process.env.VITE_ROOT_DIR = project;
require("@dcloudio/vite-plugin-uni/bin/uni.js");
