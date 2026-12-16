package conjugation_test

import (
	"reflect"
	"testing"

	"github.com/lol-hi/luckybenkyou/backend/internal/conjugation"
)

func TestSplitFurigana(t *testing.T) {
	tests := []struct {
		name    string
		surface string
		reading string
		want    []conjugation.Segment
	}{
		{
			name:    "kanji plus okurigana",
			surface: "食べる",
			reading: "たべる",
			want: []conjugation.Segment{
				{Text: "食", Ruby: "た"},
				{Text: "べる"},
			},
		},
		{
			name:    "kanji plus conjugated okurigana",
			surface: "飲みました",
			reading: "のみました",
			want: []conjugation.Segment{
				{Text: "飲", Ruby: "の"},
				{Text: "みました"},
			},
		},
		{
			name:    "pure kana",
			surface: "ゆっくりと",
			reading: "ゆっくりと",
			want: []conjugation.Segment{
				{Text: "ゆっくりと"},
			},
		},
		{
			name:    "pure kana verb",
			surface: "くる",
			reading: "くる",
			want: []conjugation.Segment{
				{Text: "くる"},
			},
		},
		{
			name:    "kuru negative kanji",
			surface: "来ない",
			reading: "こない",
			want: []conjugation.Segment{
				{Text: "来", Ruby: "こ"},
				{Text: "ない"},
			},
		},
		{
			name:    "kuru past kanji",
			surface: "来た",
			reading: "きた",
			want: []conjugation.Segment{
				{Text: "来", Ruby: "き"},
				{Text: "た"},
			},
		},
		{
			name:    "yoi negative kanji",
			surface: "良くない",
			reading: "よくない",
			want: []conjugation.Segment{
				{Text: "良", Ruby: "よ"},
				{Text: "くない"},
			},
		},
		{
			name:    "yoi past polite kanji",
			surface: "良かったです",
			reading: "よかったです",
			want: []conjugation.Segment{
				{Text: "良", Ruby: "よ"},
				{Text: "かったです"},
			},
		},
		{
			name:    "mixed compound kaimono suru",
			surface: "買い物する",
			reading: "かいものする",
			want: []conjugation.Segment{
				{Text: "買", Ruby: "か"},
				{Text: "い"},
				{Text: "物", Ruby: "もの"},
				{Text: "する"},
			},
		},
		{
			name:    "prefix plus mixed compound",
			surface: "お買い物する",
			reading: "おかいものする",
			want: []conjugation.Segment{
				{Text: "お"},
				{Text: "買", Ruby: "か"},
				{Text: "い"},
				{Text: "物", Ruby: "もの"},
				{Text: "する"},
			},
		},
		{
			name:    "prefix and suffix around single kanji",
			surface: "お兄さん",
			reading: "おにいさん",
			want: []conjugation.Segment{
				{Text: "お"},
				{Text: "兄", Ruby: "にい"},
				{Text: "さん"},
			},
		},
		{
			name:    "duplicate kana in compound iidasu",
			surface: "言い出す",
			reading: "いいだす",
			want: []conjugation.Segment{
				{Text: "言", Ruby: "い"},
				{Text: "い"},
				{Text: "出", Ruby: "だ"},
				{Text: "す"},
			},
		},
		{
			name:    "kanji iteration mark",
			surface: "人々",
			reading: "ひとびと",
			want: []conjugation.Segment{
				{Text: "人々", Ruby: "ひとびと"},
			},
		},
		{
			name:    "copula noun plain",
			surface: "学生だ",
			reading: "がくせいだ",
			want: []conjugation.Segment{
				{Text: "学生", Ruby: "がくせい"},
				{Text: "だ"},
			},
		},
		{
			name:    "copula noun neg past polite",
			surface: "学生じゃありませんでした",
			reading: "がくせいじゃありませんでした",
			want: []conjugation.Segment{
				{Text: "学生", Ruby: "がくせい"},
				{Text: "じゃありませんでした"},
			},
		},
		{
			name:    "copula adj-na neg",
			surface: "静かじゃない",
			reading: "しずかじゃない",
			want: []conjugation.Segment{
				{Text: "静", Ruby: "しず"},
				{Text: "かじゃない"},
			},
		},
		{
			name:    "copula adj-na past polite",
			surface: "嫌でした",
			reading: "いやでした",
			want: []conjugation.Segment{
				{Text: "嫌", Ruby: "いや"},
				{Text: "でした"},
			},
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := conjugation.SplitFurigana(tc.surface, tc.reading)
			if !reflect.DeepEqual(got, tc.want) {
				t.Fatalf("SplitFurigana(%q, %q) = %+v, want %+v", tc.surface, tc.reading, got, tc.want)
			}
		})
	}
}

func TestSplitFuriganaEdgeInputs(t *testing.T) {
	if got := conjugation.SplitFurigana("", ""); len(got) != 0 {
		t.Fatalf("SplitFurigana empty = %+v, want empty", got)
	}
	got := conjugation.SplitFurigana("漢", "")
	if len(got) != 1 || got[0].Text != "漢" {
		t.Fatalf("SplitFurigana empty reading = %+v, want [{Text:漢}]", got)
	}
}
