---
title: "HTB: Sea — WonderCMS RCE & Cred Reuse"
section: ctf
date: 2025-02-10
excerpt: "Writeup for the retired HTB machine \"Sea\". Exploits CVE-2023-41425 (WonderCMS XSS-to-RCE via theme upload) then pivots through credential reuse."
tags:
  - "HackTheBox"
  - "Linux"
  - "Web"
  - "CVE"
  - "Easy"
difficulty: easy
draft: false
---

## Machine Info

**OS:** Linux  |  **Difficulty:** Easy  |  **IP:** 10.10.11.28

## Enumeration

```bash
nmap -sC -sV -oN nmap/initial 10.10.11.28

PORT   STATE SERVICE VERSION
22/tcp open  ssh     OpenSSH 8.2p1 Ubuntu
80/tcp open  http    Apache httpd 2.4.41
```

Port 80 serves a static "Sea" themed site. Add `sea.htb` to `/etc/hosts` and fuzz vhosts — nothing extra.

## Web Enumeration

```bash
feroxbuster -u http://sea.htb -w /usr/share/seclists/Discovery/Web-Content/raft-medium-directories.txt

/data
/themes
/plugins
/data/database.js
```

`/data/database.js` reveals the CMS is **WonderCMS**. Version fingerprinting points to **CVE-2023-41425** — stored XSS that can be chained to upload a malicious theme and achieve RCE.

## Initial Foothold

Using a public PoC, craft a malicious theme ZIP containing a PHP webshell. Trigger the XSS payload via the contact form, which causes the admin to fetch and install the theme. Result: reverse shell as `www-data`.

```bash
nc -lvnp 9001
# shell received
www-data@sea:/var/www/sea$
```

## Lateral Movement → User

Credentials are stored hashed in `/var/www/sea/data/database.js`. Crack with hashcat:

```bash
hashcat -m 3200 hash.txt /usr/share/wordlists/rockyou.txt
```

Reuse cracked password against local users via SSH → shell as `amay` → `user.txt`.

## Privilege Escalation

```bash
sudo -l
# (root) NOPASSWD: /usr/bin/python3 /opt/monitor.sh
```

The monitoring script is world-writable or calls user-controlled input. Abuse to pop a root shell.

## Key Takeaways

- Always check CMS version — WonderCMS had a public CVE less than a year old
- Config and database files often store credentials in plain or weakly hashed form
- Credential reuse (web → SSH) is among the most common lateral movement vectors
