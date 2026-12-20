#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { KkbStack } from "../lib/kkb-stack";

const app = new cdk.App();

new KkbStack(app, "KkbStack", {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region:  process.env.CDK_DEFAULT_REGION ?? "ap-south-1",
  },
  description: "Kaun Kahan Baithega — WinterHacks 2026",
});
