import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
import 'package:image_picker/image_picker.dart';

const apiBaseUrl = String.fromEnvironment('API_BASE_URL');
const secureStorage = FlutterSecureStorage();

void main() => runApp(const FoodnoteApp());

class FoodnoteApp extends StatelessWidget {
  const FoodnoteApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
        title: '吃了没',
        debugShowCheckedModeBanner: false,
        theme: ThemeData(
            colorScheme:
                ColorScheme.fromSeed(seedColor: const Color(0xffdc704a)),
            useMaterial3: true),
        home: const RootPage(),
      );
}

class Api {
  String? token;
  Uri uri(String path) => Uri.parse('$apiBaseUrl$path');
  Map<String, String> get headers => {
        'content-type': 'application/json',
        if (token != null) 'authorization': 'Bearer $token'
      };
  Future<dynamic> request(String method, String path, [Object? body]) async {
    if (apiBaseUrl.isEmpty) {
      throw Exception('App 未配置 API 地址，请重新安装最新构建。');
    }
    final u = uri(path);
    late final http.Response response;
    try {
      final pending = switch (method) {
        'GET' => http.get(u, headers: headers),
        'POST' => http.post(u, headers: headers, body: jsonEncode(body)),
        'DELETE' => http.delete(u, headers: headers),
        _ => throw Exception('不支持的请求方式'),
      };
      response = await pending.timeout(const Duration(seconds: 20));
    } on TimeoutException {
      throw Exception('连接超时。请检查手机网络，或在手机浏览器打开 $apiBaseUrl/health 测试服务是否可达。');
    } on SocketException catch (error) {
      throw Exception('手机无法连接服务器：${error.message}。请先在手机浏览器打开 $apiBaseUrl/health 测试网络。');
    } on http.ClientException catch (error) {
      throw Exception('网络请求失败：${error.message}');
    }
    dynamic decoded;
    try {
      decoded = response.body.isEmpty ? null : jsonDecode(response.body);
    } on FormatException {
      throw Exception('服务器返回了无法识别的内容（HTTP ${response.statusCode}）。');
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      final message = decoded is Map ? decoded['error']?.toString() : null;
      if (response.statusCode == 401) throw Exception('邮箱或密码不正确。');
      if (response.statusCode == 403) {
        throw Exception('服务器拒绝了连接（HTTP 403）。请用手机浏览器打开 $apiBaseUrl/health；若出现 Cloudflare 拦截页面，请把该现象告诉我。');
      }
      throw Exception(message ?? '请求失败（HTTP ${response.statusCode}）');
    }
    return decoded;
  }

  Future<void> upload(String recordId, XFile file) async {
    final compressed = await FlutterImageCompress.compressWithFile(file.path,
        minWidth: 1280,
        minHeight: 1280,
        quality: 82,
        format: CompressFormat.jpeg);
    if (compressed == null) throw Exception('图片压缩失败');
    final request =
        http.MultipartRequest('POST', uri('/records/$recordId/images'))
          ..headers['authorization'] = 'Bearer $token';
    request.files.add(http.MultipartFile.fromBytes('file', compressed,
        filename: 'photo.jpg', contentType: MediaType('image', 'jpeg')));
    final response = await request.send().timeout(const Duration(seconds: 30));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception('图片上传失败（HTTP ${response.statusCode}）');
    }
  }
}

class RootPage extends StatefulWidget {
  const RootPage({super.key});
  @override
  State<RootPage> createState() => _RootPageState();
}

class _RootPageState extends State<RootPage> {
  final api = Api();
  bool ready = false;
  @override
  void initState() {
    super.initState();
    _restore();
  }

  Future<void> _restore() async {
    api.token = await secureStorage.read(key: 'session');
    if (mounted) setState(() => ready = true);
  }

  Future<void> _signedIn(String token) async {
    api.token = token;
    await secureStorage.write(key: 'session', value: token);
    if (mounted) setState(() {});
  }

  Future<void> _signOut() async {
    await secureStorage.delete(key: 'session');
    if (mounted) setState(() => api.token = null);
  }

  @override
  Widget build(BuildContext context) {
    if (!ready) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    return api.token == null
        ? LoginPage(api: api, onLogin: _signedIn)
        : DiaryPage(api: api, onSignOut: _signOut);
  }
}

class LoginPage extends StatefulWidget {
  const LoginPage({super.key, required this.api, required this.onLogin});
  final Api api;
  final Future<void> Function(String token) onLogin;
  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final email = TextEditingController();
  final password = TextEditingController();
  bool busy = false;
  bool obscurePassword = true;
  String? error;

  @override
  void dispose() {
    email.dispose();
    password.dispose();
    super.dispose();
  }

  Future<void> login() async {
    if (busy) return;
    if (email.text.trim().isEmpty || password.text.isEmpty) {
      setState(() => error = '请填写邮箱和密码。');
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final result = await widget.api.request('POST', '/auth/login', {
        'email': email.text.trim(),
        'password': password.text,
      });
      final token = result is Map ? result['token'] : null;
      if (token is! String || token.isEmpty) {
        throw Exception('服务器未返回登录凭证，请稍后重试。');
      }
      await widget.onLogin(token);
    } catch (e) {
      if (mounted) {
        setState(() => error = e.toString().replaceFirst('Exception: ', ''));
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Scaffold(
      backgroundColor: const Color(0xfffff8f2),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) => SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 26, vertical: 30),
            child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: constraints.maxHeight - 60),
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 440),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Center(
                        child: Container(
                          width: 82,
                          height: 82,
                          decoration: BoxDecoration(
                            color: const Color(0xffffe5d6),
                            borderRadius: BorderRadius.circular(26),
                          ),
                          child: const Icon(Icons.ramen_dining_rounded,
                              size: 46, color: Color(0xffa44f32)),
                        ),
                      ),
                      const SizedBox(height: 20),
                      Text('吃了没',
                          textAlign: TextAlign.center,
                          style: Theme.of(context)
                              .textTheme
                              .headlineLarge
                              ?.copyWith(fontWeight: FontWeight.w800, color: const Color(0xff38251d))),
                      const SizedBox(height: 8),
                      Text('记下喜欢的每一口，也帮你决定下一顿。',
                          textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.bodyLarge?.copyWith(color: const Color(0xff806d63))),
                      const SizedBox(height: 34),
                      TextField(
                        controller: email,
                        keyboardType: TextInputType.emailAddress,
                        textInputAction: TextInputAction.next,
                        autofillHints: const [AutofillHints.username, AutofillHints.email],
                        decoration: InputDecoration(
                          labelText: '邮箱',
                          prefixIcon: const Icon(Icons.mail_outline_rounded),
                          filled: true,
                          fillColor: Colors.white,
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: BorderSide.none),
                          enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: const BorderSide(color: Color(0xffeadbd1))),
                          focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: BorderSide(color: colors.primary, width: 1.5)),
                        ),
                      ),
                      const SizedBox(height: 14),
                      TextField(
                        controller: password,
                        obscureText: obscurePassword,
                        textInputAction: TextInputAction.done,
                        autofillHints: const [AutofillHints.password],
                        onSubmitted: (_) => login(),
                        decoration: InputDecoration(
                          labelText: '密码',
                          prefixIcon: const Icon(Icons.lock_outline_rounded),
                          suffixIcon: IconButton(
                            tooltip: obscurePassword ? '显示密码' : '隐藏密码',
                            onPressed: () => setState(() => obscurePassword = !obscurePassword),
                            icon: Icon(obscurePassword ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                          ),
                          filled: true,
                          fillColor: Colors.white,
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: BorderSide.none),
                          enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: const BorderSide(color: Color(0xffeadbd1))),
                          focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: BorderSide(color: colors.primary, width: 1.5)),
                        ),
                      ),
                      if (error != null) ...[
                        const SizedBox(height: 16),
                        Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(color: const Color(0xffffe9e5), borderRadius: BorderRadius.circular(14)),
                          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            const Icon(Icons.error_outline, color: Color(0xffb23b32)),
                            const SizedBox(width: 10),
                            Expanded(child: Text(error!, style: const TextStyle(color: Color(0xff8e2d27), height: 1.35))),
                          ]),
                        ),
                      ],
                      const SizedBox(height: 22),
                      SizedBox(
                        height: 56,
                        child: FilledButton(
                          onPressed: busy ? null : login,
                          style: FilledButton.styleFrom(
                            backgroundColor: const Color(0xffa44f32),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
                          ),
                          child: busy
                              ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                              : const Text('登录', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextButton.icon(
                        onPressed: busy ? null : () async {
                          setState(() { busy = true; error = null; });
                          try {
                            final health = await widget.api.request('GET', '/health');
                            if (mounted) setState(() => error = health is Map && health['ok'] == true ? null : '服务已连接，但健康检查响应异常。');
                            if (mounted && health is Map && health['ok'] == true) {
                              ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('服务器连接正常')));
                            }
                          } catch (e) {
                            if (mounted) setState(() => error = e.toString().replaceFirst('Exception: ', ''));
                          } finally {
                            if (mounted) setState(() => busy = false);
                          }
                        },
                        icon: const Icon(Icons.wifi_tethering_rounded, size: 18),
                        label: const Text('测试服务器连接'),
                        style: TextButton.styleFrom(foregroundColor: const Color(0xff8a5944)),
                      ),
                      const SizedBox(height: 4),
                      const Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                        Icon(Icons.lock_rounded, size: 15, color: Color(0xff9a877c)),
                        SizedBox(width: 6),
                        Text('仅自己可见 · 私密保存', style: TextStyle(color: Color(0xff9a877c), fontSize: 13)),
                      ]),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class DiaryPage extends StatefulWidget {
  const DiaryPage({super.key, required this.api, required this.onSignOut});
  final Api api;
  final VoidCallback onSignOut;
  @override
  State<DiaryPage> createState() => _DiaryPageState();
}

class _DiaryPageState extends State<DiaryPage> {
  late Future<List<dynamic>> records = load();
  Future<List<dynamic>> load() async =>
      List<dynamic>.from(await widget.api.request('GET', '/records'));
  Future<void> refresh() async {
    setState(() => records = load());
    await records;
  }

  String ratingText(String value) =>
      switch (value) { 'good' => '好评', 'bad' => '差评', _ => '一般' };
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('吃了没'), actions: [
          IconButton(
              tooltip: '吃什么转盘',
              onPressed: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                      builder: (_) => WheelPage(api: widget.api))),
              icon: const Icon(Icons.casino_outlined)),
          IconButton(
              tooltip: '退出登录',
              onPressed: widget.onSignOut,
              icon: const Icon(Icons.logout))
        ]),
        body: FutureBuilder<List<dynamic>>(
            future: records,
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) {
                return const Center(child: CircularProgressIndicator());
              }
              if (snapshot.hasError) {
                return Center(
                    child: Text('读取失败：${snapshot.error}',
                        textAlign: TextAlign.center));
              }
              final items = snapshot.data ?? [];
              if (items.isEmpty) {
                return RefreshIndicator(
                    onRefresh: refresh,
                    child: ListView(children: const [
                      SizedBox(height: 180),
                      Center(child: Text('还没有饮食记录，点右下角添加第一条吧'))
                    ]));
              }
              return RefreshIndicator(
                  onRefresh: refresh,
                  child: ListView.separated(
                      padding: const EdgeInsets.all(16),
                      itemCount: items.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 8),
                      itemBuilder: (context, index) {
                        final item =
                            Map<String, dynamic>.from(items[index] as Map);
                        final when =
                            DateTime.tryParse('${item['eaten_at']}')?.toLocal();
                        final subtitle = [
                          if ('${item['category_name'] ?? ''}'.isNotEmpty)
                            '${item['category_name']}',
                          if ('${item['shop_name'] ?? ''}'.isNotEmpty)
                            '${item['shop_name']}',
                          if (when != null)
                            '${when.year}-${when.month.toString().padLeft(2, '0')}-${when.day.toString().padLeft(2, '0')}'
                        ].join(' · ');
                        final photoList =
                            item['images'] as List<dynamic>? ?? const [];
                        final leading = photoList.isEmpty
                            ? CircleAvatar(
                                child: Icon(switch (item['rating']) {
                                'good' => Icons.thumb_up_alt,
                                'bad' => Icons.thumb_down_alt,
                                _ => Icons.thumbs_up_down
                              }))
                            : ClipRRect(
                                borderRadius: BorderRadius.circular(8),
                                child: Image.network(
                                    widget.api
                                        .uri('/images/${photoList.first['id']}')
                                        .toString(),
                                    headers: widget.api.headers,
                                    width: 52,
                                    height: 52,
                                    fit: BoxFit.cover,
                                    errorBuilder: (_, __, ___) =>
                                        const CircleAvatar(
                                            child: Icon(Icons.broken_image))));
                        return Card(
                            child: ListTile(
                                leading: leading,
                                title: Text('${item['dish_name']}'),
                                subtitle: Text(
                                    '$subtitle\n${ratingText('${item['rating']}')}'),
                                isThreeLine: true,
                                trailing: IconButton(
                                    icon: const Icon(Icons.delete_outline),
                                    onPressed: () async {
                                      await widget.api.request(
                                          'DELETE', '/records/${item['id']}');
                                      await refresh();
                                    })));
                      }));
            }),
        floatingActionButton: FloatingActionButton.extended(
            onPressed: () async {
              final saved = await Navigator.push<bool>(
                  context,
                  MaterialPageRoute(
                      builder: (_) => AddRecordPage(api: widget.api)));
              if (saved == true) refresh();
            },
            icon: const Icon(Icons.add),
            label: const Text('记一笔')),
      );
}

class AddRecordPage extends StatefulWidget {
  const AddRecordPage({super.key, required this.api});
  final Api api;
  @override
  State<AddRecordPage> createState() => _AddRecordPageState();
}

class _AddRecordPageState extends State<AddRecordPage> {
  final shop = TextEditingController(),
      dish = TextEditingController(),
      location = TextEditingController(),
      notes = TextEditingController();
  List<dynamic> categories = [];
  String? category;
  String rating = 'good';
  XFile? photo;
  bool busy = false;
  String? error;
  @override
  void initState() {
    super.initState();
    widget.api.request('GET', '/categories').then((v) {
      if (mounted) setState(() => categories = List<dynamic>.from(v));
    }).catchError((_) {});
  }

  Future<void> choosePhoto() async {
    final picked = await ImagePicker()
        .pickImage(source: ImageSource.gallery, imageQuality: 88);
    if (picked != null) setState(() => photo = picked);
  }

  Future<void> save() async {
    if (dish.text.trim().isEmpty) {
      setState(() => error = '请填写菜名');
      return;
    }
    setState(() => busy = true);
    try {
      final result = await widget.api.request('POST', '/records', {
        'dish_name': dish.text.trim(),
        'shop_name': shop.text.trim(),
        'category_id': category,
        'rating': rating,
        'location_text': location.text.trim(),
        'notes': notes.text.trim(),
        'eaten_at': DateTime.now().toUtc().toIso8601String()
      });
      if (photo != null) {
        await widget.api.upload(result['id'] as String, photo!);
      }
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      setState(() => error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('添加饮食记录')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        TextField(
            controller: dish,
            decoration: const InputDecoration(
                labelText: '菜名 *', border: OutlineInputBorder())),
        const SizedBox(height: 12),
        TextField(
            controller: shop,
            decoration: const InputDecoration(
                labelText: '店铺名称', border: OutlineInputBorder())),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
            initialValue: category,
            decoration: const InputDecoration(
                labelText: '分类', border: OutlineInputBorder()),
            items: categories
                .map((c) => DropdownMenuItem<String>(
                    value: c['id'] as String, child: Text(c['name'] as String)))
                .toList(),
            onChanged: (v) => setState(() => category = v)),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
            initialValue: rating,
            decoration: const InputDecoration(
                labelText: '评价', border: OutlineInputBorder()),
            items: const [
              DropdownMenuItem(value: 'good', child: Text('好评')),
              DropdownMenuItem(value: 'ok', child: Text('一般')),
              DropdownMenuItem(value: 'bad', child: Text('差评'))
            ],
            onChanged: (v) => setState(() => rating = v ?? 'good')),
        const SizedBox(height: 12),
        TextField(
            controller: location,
            decoration: const InputDecoration(
                labelText: '位置（可选）', border: OutlineInputBorder())),
        const SizedBox(height: 12),
        TextField(
            controller: notes,
            maxLines: 3,
            decoration: const InputDecoration(
                labelText: '备注', border: OutlineInputBorder())),
        const SizedBox(height: 12),
        OutlinedButton.icon(
            onPressed: choosePhoto,
            icon: const Icon(Icons.photo),
            label: Text(photo == null ? '添加一张图片' : '已选择：${photo!.name}')),
        if (error != null)
          Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(error!,
                  style:
                      TextStyle(color: Theme.of(context).colorScheme.error))),
        const SizedBox(height: 16),
        FilledButton(
            onPressed: busy ? null : save, child: Text(busy ? '保存中…' : '保存记录')),
      ]));
}

class WheelPage extends StatefulWidget {
  const WheelPage({super.key, required this.api});
  final Api api;
  @override
  State<WheelPage> createState() => _WheelPageState();
}

class _WheelPageState extends State<WheelPage> {
  List<dynamic> wheels = [];
  String? selected;
  bool busy = false;
  String? picked;
  Future<void> reload() async {
    final data = List<dynamic>.from(await widget.api.request('GET', '/wheels'));
    if (data.isEmpty) {
      final created =
          await widget.api.request('POST', '/wheels', {'name': '想吃什么'});
      data.add(created);
    }
    if (mounted) {
      setState(() {
        wheels = data;
        selected ??= data.first['id'] as String;
      });
    }
  }

  @override
  void initState() {
    super.initState();
    reload().catchError((_) {});
  }

  Map<String, dynamic>? get current {
    for (final w in wheels) {
      if (w['id'] == selected) return Map<String, dynamic>.from(w as Map);
    }
    return null;
  }

  Future<void> addItem() async {
    final c = TextEditingController();
    final name = await showDialog<String>(
        context: context,
        builder: (ctx) => AlertDialog(
                title: const Text('添加选项'),
                content: TextField(
                    controller: c,
                    autofocus: true,
                    decoration: const InputDecoration(hintText: '例如：火锅')),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(ctx),
                      child: const Text('取消')),
                  FilledButton(
                      onPressed: () => Navigator.pop(ctx, c.text.trim()),
                      child: const Text('添加'))
                ]));
    if (name == null || name.isEmpty) return;
    await widget.api.request('POST', '/wheels/$selected/items', {'name': name});
    await reload();
  }

  Future<void> spin() async {
    final items = List<dynamic>.from(current?['items'] ?? []);
    if (items.isEmpty) {
      setState(() => picked = '先添加几个想吃的选项');
      return;
    }
    final total =
        items.fold<int>(0, (sum, item) => sum + (item['weight'] as int));
    var r = DateTime.now().microsecondsSinceEpoch % total;
    for (final item in items) {
      r -= item['weight'] as int;
      if (r < 0) {
        setState(() => picked = item['name'] as String);
        return;
      }
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('今天吃什么')),
      body: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(children: [
            DropdownButtonFormField<String>(
                initialValue: selected,
                decoration: const InputDecoration(
                    labelText: '转盘', border: OutlineInputBorder()),
                items: wheels
                    .map((w) => DropdownMenuItem(
                        value: w['id'] as String,
                        child: Text(w['name'] as String)))
                    .toList(),
                onChanged: (v) => setState(() => selected = v)),
            const SizedBox(height: 16),
            Expanded(
                child: ListView(children: [
              ...(current?['items'] as List<dynamic>? ?? [])
                  .map((item) => ListTile(
                      title: Text(item['name'] as String),
                      trailing: IconButton(
                          icon: const Icon(Icons.close),
                          onPressed: () async {
                            await widget.api.request(
                                'DELETE', '/wheel-items/${item['id']}');
                            await reload();
                          }))),
              ListTile(
                  leading: const Icon(Icons.add),
                  title: const Text('添加吃的选项'),
                  onTap: addItem)
            ])),
            if (picked != null)
              Padding(
                  padding: const EdgeInsets.all(18),
                  child: Text('🎉  $picked',
                      style: Theme.of(context).textTheme.headlineSmall)),
            SizedBox(
                width: 220,
                height: 52,
                child: FilledButton.icon(
                    onPressed: busy ? null : spin,
                    icon: const Icon(Icons.casino),
                    label: const Text('转一下')))
          ])));
}
