import * as React from "react";
import renderer, { act } from "react-test-renderer";
import { AppThemeProvider } from "@/theme";
import { ThemedText } from "../ThemedText";

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
}));

it("renders correctly", async () => {
  let tree: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(
      <AppThemeProvider>
        <ThemedText>Snapshot test!</ThemedText>
      </AppThemeProvider>
    );
  });

  expect(tree!.toJSON()).toMatchSnapshot();
});
