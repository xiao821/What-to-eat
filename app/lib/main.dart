import 'dart:convert';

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
        title: '食记',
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
      throw Exception('请用 --dart-define=API_BASE_URL=https://你的 Worker 域名 启动');
    }
    final u = uri(path);
    final response = switch (method) {
      'GET' => await http.get(u, headers: headers),
      'POST' => await http.post(u, headers: headers, body: jsonEncode(body)),
      'DELETE' => await http.delete(u, headers: headers),
      _ => throw Exception('Unsupported request'),
    };
    final decoded = response.body.isEmpty ? null : jsonDecode(response.body);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception(decoded is Map ? decoded['error'] ?? '请求失败' : '请求失败');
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
    final response = await request.send();
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception('图片上传失败');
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
  final ValueChanged<String> onLogin;
  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final email = TextEditingController();
  final password = TextEditingController();
  bool busy = false;
  String? error;
  Future<void> login() async {
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final result = await widget.api.request('POST', '/auth/login',
          {'email': email.text.trim(), 'password': password.text});
      widget.onLogin(result['token'] as String);
    } catch (e) {
      setState(() => error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      body: Center(
          child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Padding(
                  padding: const EdgeInsets.all(28),
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    const Icon(Icons.ramen_dining, size: 56),
                    const SizedBox(height: 12),
                    Text('我的食记',
                        style: Theme.of(context).textTheme.headlineMedium),
                    const SizedBox(height: 28),
                    TextField(
                        controller: email,
                        keyboardType: TextInputType.emailAddress,
                        decoration: const InputDecoration(
                            labelText: '邮箱', border: OutlineInputBorder())),
                    const SizedBox(height: 12),
                    TextField(
                        controller: password,
                        obscureText: true,
                        decoration: const InputDecoration(
                            labelText: '密码', border: OutlineInputBorder()),
                        onSubmitted: (_) => login()),
                    if (error != null)
                      Padding(
                          padding: const EdgeInsets.only(top: 10),
                          child: Text(error!,
                              style: TextStyle(
                                  color: Theme.of(context).colorScheme.error))),
                    const SizedBox(height: 18),
                    SizedBox(
                        width: double.infinity,
                        child: FilledButton(
                            onPressed: busy ? null : login,
                            child: Text(busy ? '正在登录…' : '登录'))),
                  ])))));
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
        appBar: AppBar(title: const Text('我的食记'), actions: [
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
