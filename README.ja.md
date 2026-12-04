[English](README.md) · [Português (BR)](README.pt-BR.md) · [日本語](README.ja.md) · [Español](README.es.md)

# Arcane Poker

[Arcane Poker をプレイする](https://arcanepoker.pages.dev/)。一人用の戦術ポーカー・ローグライクです。魔導書を組んでデュエルに挑み、全三幕のクロニクルを進めたり、分岐する遠征ルートを探索したりできます。アルカナを使って魔法を発動し、防御のリアクションを取ります。ショーダウンでは、勝敗を分けた手札二枚と共有カード三枚の組み合わせを確認できます。

### ゲームの画面

以前のローカルビルドの画面です。ポータルには開発用メニューが表示されています。

![Arcane Poker のポータル画面](reports/goal07_2b/captures/menu_1366x820.png)

[ショーダウンと役の比較](reports/goal07_2b/captures/showdown_1024x768.png)

ゲームの対応言語はブラジルポルトガル語、英語、中南米スペイン語です。対戦中も設定画面の言語メニューから切り替えられます。[ローカライズガイド](docs/INTERNATIONALIZATION.md)。

## アーキテクチャ

山札、有効なアクション、勝敗は Python のルールエンジンが管理します。FastAPI は、各プレイヤーに公開してよい状態と発生順のイベントを React に渡します。伏せ札、内部シード、未発生のイベントはサーバー側に保持します。ホスト版は PostgreSQL のトランザクションで進行状況を保存し、プレイヤーごとに書き込みを直列化します。Pages Function はオリジンを確認してゲーム API に転送します。ローカル版は JSON に保存し、ホストサービスを必要としません。[アーキテクチャ](docs/ARCHITECTURE.md) · [ルール](docs/RULES_AND_POWERS.md)

Web ベータ版の対戦相手はヒューリスティックで動作します。ローカルの開発環境では、CPU 上でアクションマスク付き PPO の学習、チェックポイントの保存、席を入れ替える対戦評価を実行できます。[学習と評価](docs/TRAINING.md)

## ローカルで実行

Python 3.13 と Node.js 24.19.0 を用意します。チェックアウトのルートで実行し、[http://127.0.0.1:8000](http://127.0.0.1:8000/) を開きます。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-runtime.txt
Push-Location frontend
npm ci
npm run build
Pop-Location
.\start-dev.ps1
```

## テストとリリースの検証

開発リポジトリの CI では、lint、型検査、ユニットテスト、使い捨て PostgreSQL を使う統合テスト、ローカル版と Web 版のビルド、Pages Function テスト、Playwright を実行します。依存関係と認証情報の混入も検査します。依存関係のインストール後、次のコマンドで Pages Function を検証できます。

```powershell
Push-Location frontend
npm run check:i18n
node --test tests/*.test.mjs
Pop-Location
```

Playwright は、対戦画面、魔法、アクセシビリティに関わる表示、進行状況の保存、Web 版の境界をテストデータで検証します。テストデータには一時ディレクトリを使います。

[公開スナップショット用の CI](.github/workflows/source-ci.yml) は、公開されたコードを使い捨てのテストデータで検証します。リポジトリへの権限は読み取り専用で、コードとビルドの検証のみを行います。

## 制限事項とクレジット

Web ベータ版ではゲストプレイと任意の Google ログインに対応しています。無料プランの API は起動に時間がかかる場合があります。対戦にはデスクトップ環境を推奨します。このスナップショットの独自コードは[PolyForm Noncommercial 1.0.0](LICENSE)で公開されています。[ライセンスの範囲](LICENSING.md)には既存の MIT 許諾と第三者の利用条件が記載されています。[サードパーティー音源のクレジット](docs/THIRD_PARTY_AUDIO_LICENSES.md)。[音源の来歴](docs/AUDIO_PROVENANCE_MANIFEST.json) · [貢献ポリシー](CONTRIBUTING.md) · [脆弱性の非公開報告](SECURITY.md)。
