use super::*;
use kit::{FileKind, FilePicker};
use std::{io, path::PathBuf};

struct Host(Option<PathBuf>);
impl FilePicker for Host {
    fn pick_file(&mut self, kind: FileKind) -> io::Result<Option<PathBuf>> {
        assert_eq!(kind, FileKind::Any);
        Ok(self.0.take())
    }
}

#[test]
fn choosing_then_cancelling_keeps_the_title_and_path_private_by_default() {
    let ctx = egui::Context::default();
    let mut card = Card::default();
    let file = PathBuf::from("本地资料").join("夏天.png");
    let mut host = Host(Some(file.clone()));
    let a = Preferences::default().resolve(false, false);
    let mut press = |card: &mut Card, key| {
        let input = egui::RawInput {
            events: vec![egui::Event::Key {
                key,
                physical_key: Some(key),
                pressed: true,
                repeat: false,
                modifiers: egui::Modifiers::COMMAND,
            }],
            ..Default::default()
        };
        let mut output = ctx.run_ui(input, |ui| card.show(ui, a, &mut host, false));
        output.textures_delta.clear();
        output.platform_output.commands
    };
    press(&mut card, egui::Key::O);
    assert_eq!(card.title, "夏天");
    card.title = "私人草稿".into();
    press(&mut card, egui::Key::O);
    assert_eq!(card.path.as_ref(), Some(&file));
    let copied = press(&mut card, egui::Key::Enter);
    assert!(
        copied
            .iter()
            .any(|c| matches!(c,egui::OutputCommand::CopyText(s) if s=="私人草稿"))
    );
    card.include_path = true;
    let copied = press(&mut card, egui::Key::Enter);
    assert!(copied.iter().any(|c|matches!(c,egui::OutputCommand::CopyText(s) if s==&format!("私人草稿\n{}",file.display()))));
}

#[test]
fn preferences_reopen_by_id_without_recording_user_input() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("mode.json");
    assert_eq!(host::load(&file).unwrap(), Mode::System);
    host::save(&file, Mode::Dark).unwrap();
    host::save(&file, Mode::Light).unwrap();
    assert_eq!(host::load(&file).unwrap(), Mode::Light);
    assert_eq!(std::fs::read_to_string(file).unwrap(), r#""light""#);
}
