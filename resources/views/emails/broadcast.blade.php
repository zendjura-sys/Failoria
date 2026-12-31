<!doctype html>
<html lang="uk">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $subject }}</title>
</head>
<body style="margin:0;padding:24px;background:#0E1022;color:#F3F2EC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#171933;border:1px solid #3f3828;border-radius:12px;overflow:hidden;">
        <tr>
            <td style="padding:20px 24px;background:#0B0D1D;border-bottom:1px solid #3f3828;">
                <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#56CCF2;font-weight:700;">GCDEV STUDIO ◆ FAILORIA</div>
                <h1 style="margin:8px 0 0;font-size:22px;line-height:1.25;color:#D9B86C;font-weight:700;">{{ $subject }}</h1>
            </td>
        </tr>
        <tr>
            <td style="padding:24px;font-size:15px;line-height:1.65;color:#F3F2EC;">
                @if (! empty($recipientName))
                    <p style="margin:0 0 14px;color:#9A9BB8;">{{ $recipientName }},</p>
                @endif
                <div style="white-space:pre-line;">{{ $bodyText }}</div>
            </td>
        </tr>
        <tr>
            <td style="padding:16px 24px;background:#111329;border-top:1px solid #2a2d4c;font-size:12px;color:#9A9BB8;">
                <div>{{ $siteName }} · <a href="{{ $siteUrl }}" style="color:#56CCF2;text-decoration:none;">{{ $siteUrl }}</a></div>
                @if (! empty($unsubscribeUrl))
                    <div style="margin-top:8px;">
                        <a href="{{ $unsubscribeUrl }}" style="color:#9A9BB8;text-decoration:underline;">Відписатися від розсилки / Unsubscribe</a>
                    </div>
                @endif
            </td>
        </tr>
    </table>
</body>
</html>
