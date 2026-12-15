#!/usr/bin/env python3
"""Initialize the first private Foodnote account through the Worker bootstrap endpoint."""

import getpass
import json
import subprocess
import sys


def prompt(text: str) -> str:
    with open('/dev/tty', 'r', encoding='utf-8') as tty:
        print(text, end='', flush=True)
        return tty.readline().strip()


def main() -> int:
    base = prompt('Worker 地址 [https://foodnote-api.1454097327.workers.dev]: ').strip().rstrip('/')
    if not base:
        base = 'https://foodnote-api.1454097327.workers.dev'
    email = prompt('App 邮箱: ')
    secret = getpass.getpass('输入 BOOTSTRAP_SECRET: ')
    password = getpass.getpass('设置新的 App 密码（至少 12 位）: ')

    if len(password) < 12:
        print('密码至少需要 12 位。')
        return 2

    payload = json.dumps({'email': email, 'password': password}, ensure_ascii=False)
    curl_config = '\n'.join([
        f'url = {json.dumps(base + "/auth/bootstrap")}',
        'request = "POST"',
        f'header = {json.dumps("content-type: application/json")}',
        f'header = {json.dumps("x-bootstrap-secret: " + secret)}',
        f'data-binary = {json.dumps(payload)}',
        'user-agent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"',
    ])
    result = subprocess.run(
        ['curl', '--silent', '--show-error', '--write-out', '\\n%{http_code}', '--config', '-'],
        input=curl_config,
        text=True,
        capture_output=True,
        check=False,
    )
    if result.returncode != 0:
        print('请求未能连接到 Worker。请确认网络和 Worker 地址。')
        if result.stderr:
            print(result.stderr.strip())
        return result.returncode

    body, _, status_text = result.stdout.rpartition('\n')
    if status_text == '201':
        print('账号初始化成功（HTTP 201）。')
        return 0
    print(f'初始化失败（HTTP {status_text or "未知"}）。')
    if body:
        print(body[:1000])
    return 1


if __name__ == '__main__':
    raise SystemExit(main())
