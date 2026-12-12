# Identidade Visual

> Paleta e tokens de design do aplicativo (verde + azul-marinho), usados em
> `frontend/css/styles.css` e nos ícones do PWA.

## Paleta

| Token              | Hex       | Uso                                     |
|--------------------|-----------|------------------------------------------|
| `--color-primary`      | `#8DC93C` | Verde claro (início do gradiente) |
| `--color-primary-dark` | `#23B449` | Verde escuro (fim do gradiente) |
| `--color-secondary`    | `#27245F` | Azul-marinho (cabeçalho, textos de destaque) |
| `--color-bg`           | `#F5F6F8` | Fundo neutro claro |
| `--color-surface`      | `#FFFFFF` | Cards / superfícies                      |
| `--color-text`         | `#1E1B3A` | Texto principal (variação escurecida do secundário) |
| `--color-text-muted`   | `#6B6F87` | Texto secundário                         |
| `--color-success`      | `#23B449` | Aprovado (reaproveita o verde da marca)  |
| `--color-danger`       | `#C0392B` | Reprovado (fora da marca — cor funcional necessária) |
| `--color-warning`      | `#E0A800` | Pendência / atenção                      |

**Nota:** fundo neutro e cores de erro/alerta foram escolhidos para manter contraste e legibilidade em ambiente
industrial (tablet, possivelmente sob luz forte), preservando a identidade
verde + azul-marinho da marca. Cores de aprovado/reprovado usam
verde/vermelho por convenção universal de segurança industrial — isso não
deve ser alterado por estética.

## Gradiente de marca

```
--gradient-primary: linear-gradient(135deg, #8DC93C 0%, #23B449 100%);
```

Uso sugerido: cabeçalho do app, botão principal "NOVA CALIBRAÇÃO", indicador
de status "APROVADO".

## Estilo geral (a aplicar nas Fases 2/5)

- Cards: fundo branco, cantos arredondados (12–16px), sombra leve.
- Botões primários: fundo com `--gradient-primary`, texto branco, cantos
  arredondados (10–12px), altura mínima 56px (alvo de toque).
- Hierarquia: azul-marinho (`--color-secondary`) para títulos e textos de
  alta importância; verde para ações positivas/confirmação.
- Sem gradientes decorativos fora do necessário — o gradiente é reservado
  para elementos de destaque.

## Ícone do app (PWA)

Mostrador de manômetro (arco em gradiente verde, ponteiro branco) sobre fundo
azul-marinho. Arquivos em `frontend/assets/icons/`, referenciados no
`manifest.json`:
- 192x192 e 512x512 (padrão PWA)
- maskable 192x192 e 512x512 (com margem de segurança)
- apple-touch-icon 180x180 e favicon 32x32
